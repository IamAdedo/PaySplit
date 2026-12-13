# Session Handoff

Everything a new session needs to continue this project without missing anything.
Read this first, then `docs/web-ui-port-plan.md` for the UI port details.

---

## 1. Project in one paragraph

PaySplit is a Nigerian fintech product (NGN, integer kobo) that splits a user's
salary into savings wallets and beneficiary transfers according to rules, with a
double-entry ledger. The repo is a pnpm monorepo with a Next.js web app, a
NestJS/Fastify API, a BullMQ worker, and a Fastify fake provider for tests.
`docs/PaySplit-PRD-v2.md` is the current product model (virtual salary account,
wallets, beneficiaries, split executions); v0/v1 are historical.

## 2. The owner's rules (non-negotiable)

1. **UI must match the Figma exactly.** The Figma file is the source of truth:
   - Web frames: https://www.figma.com/design/W1YsCEjymERKmMH3hb5rHA/PaySplit--Copy-?node-id=1-8
   - Mobile frames: https://www.figma.com/design/W1YsCEjymERKmMH3hb5rHA/PaySplit--Copy-?node-id=1-9
   - **Use the reference frontend as the implementation of Figma** (it was
     correctly fetched from Figma): `C:\Users\HNTR\Desktop\adedo\myProject\PaySplit_Talent_Nation`
     (Vite + React Router + Tailwind v4, 171 source files, fully implemented).
   - **Never recreate a screen from scratch.** Copy the reference markup and adapt
     only what the stack requires (React Router → Next.js, Vite env → Next env,
     their API layer → ours). If a page is genuinely missing from the reference,
     document that and only then improvise.
2. **Strict TDD** (AGENTS RULE-001): failing test first, then implementation.
   100% branch coverage gates on `packages/shared` and `packages/ledger`.
3. **Commit after every completed stage; push automatically at 5 commits ahead**
   (or push earlier when the owner needs to see a deployment).
4. **Keep docs current**: `README.md`, `docs/TOOL_CHOICES.md`, `docs/TECHNICAL_QA.md`
   whenever choices change, plus this handoff and the port plan.
5. **Strictly Nigeria.** No international KYC/markets.
6. **Email = Gmail SMTP** (nodemailer) in real mode, fake provider in test mode.
7. **Deployment = Vercel services** (web public at `/`, API under `/api`). Do not
   deploy or bind the fake provider to Vercel. When the project is complete,
   **verify the deployment with the Vercel MCP tools and fix any reported bugs.**
8. Never stop midway on a stage: finish the current steps before moving on.

## 3. Repo facts

- GitHub: `IamAdedo/PaySplit` (main). Local: `C:\Users\HNTR\Desktop\adedo\myProject\myRepo\PaySplit`.
- Layout: `apps/{api,worker,web,fake-provider}`, `packages/{shared,ledger,providers,config}`,
  `infra/` (compose + Dockerfile), `docs/`, root `vercel.json`.
- Docs moved into `docs/`: `AGENTS.md`, `PaySplit-PRD-v{0,1,2}.md`,
  `TOOL_CHOICES.md`, `TECHNICAL_QA.md` (root `AGENTS.md` no longer auto-loads;
  read `docs/AGENTS.md`).
- Other docs: `docs/assumptions.md` (A-001…A-014), `docs/security-review.md`,
  `docs/prd-v1.2-delta.md`, `docs/web-ui-port-plan.md`, `docs/demo-script.md`,
  `docs/runbooks/{deployment,rollback,key-rotation}.md`, `docs/openapi.json`.

## 4. What is DONE

### Foundations

- pnpm monorepo, shared TS/ESLint/Prettier configs, Husky + lint-staged, GitHub Actions CI
  (lint, typecheck, tests, build, secret scan, production-only audit), Docker Compose
  (Postgres 16 + Redis 7 + service placeholders), migrated `paysplit_test` DB.

### Domain packages (`packages/shared`, `packages/ledger`) - 100% branch coverage gates

- Integer-kobo money math, basis points, BigInt-exact percentage math.
- `allocate()` (v1: reduce/skip, fees) and `allocateSplit()` (v2: priority order,
  percentage of the original salary, skip-never-partial, remainder, overall status).
- Mandate/cycle/payout state machines with guards; Zod schemas for every domain.
- AES-256-GCM field encryption with key ring; notification templates; TOTP;
  salary detection (payday window, rules, LLM scorer + PII redaction + eval gate).
- Ledger postings: direct debit, payout, fee, refund, reversal + v2 salary receipt,
  wallet allocation, beneficiary payout, wallet→salary. DB-enforced zero-sum trigger.

### Database (`apps/api/prisma`)

Migrations for: core v1 tables, auth (OTP/refresh tokens), admin auth + settings,
v2 (salary_accounts, wallets, beneficiaries, split_rules with wallet-XOR-beneficiary
SQL check, split_executions(+lines), wallet_movements, admin_salary_payins),
verifications, user settings columns.

### Providers (`packages/providers`)

Paystack-shaped HTTP payment adapter (mandates, charges, transfers, recipients,
pay-in, webhook verification), KYC adapter, bank-data adapter, SMS adapter,
Gmail SMTP email adapter, fake provider (all PRD 12.6 scenarios, signed webhooks,
duplicate/out-of-order events, bank feed), v2 ports + region router + normalized
statuses.

### API (`apps/api`)

Auth (signup with first/last name + email, email OTP, setup token, set-password,
login, refresh rotation + reuse detection, logout, password reset, step-up OTP,
lockouts, rate limits), KYC v2 (BVN-or-NIN + liveness),
salary accounts, admin salary pay-ins, wallets, beneficiaries, split rules,
Run Now preview/request, transactions (feed/detail/receipt/CSV), settings,
admin (MFA login, users/cycles/payouts, payout retry, reconciliation, cycle
resume, kill switch), webhook receivers, generated OpenAPI.

### Worker (`apps/worker`)

BullMQ queue + repeatable jobs; payday scheduler, cycle executor, payout
retry/refund/reconciliation, notification dispatcher, split executor,
salary pay-in processor, manual Run Now processor, wallet-movement processor;
`--once` mode for E2E/ops.

### Web (`apps/web`) - Next.js App Router

Ported from the reference (design system + auth shell), see section 6.

### Deployment

- Vercel project `paysplit_tnbuild` (project `prj_nlhRiwClXde1RBg55bpX6XgEi09t`,
  team `team_eprbip4mD8vsY0VmUAHW53B5`), configured by root `vercel.json`
  (services: `api` under `/api`, `web` at `/`).
- Latest deployment of the pushed commit is **READY**, `get_runtime_errors`
  reports none. (Earlier ERROR deploys were fixed by building workspace
  dependencies before each service build via per-service `buildCommand`.)
- The API build script runs `prisma generate && tsc`. Keep it: Vercel can reuse
  a cached install whose generated Prisma client predates a schema change, and
  the build then fails with "property does not exist" errors.
- **Vercel Authentication (SSO) is enabled** on the project - the owner must
  decide whether to disable it for public access.
- The owner adds environment variables on the server side. Required:
  - API: `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `ADMIN_JWT_SECRET`,
    `FIELD_ENCRYPTION_KEY`, `APP_ORIGIN`, `API_PREFIX=api/v1`,
    `PAYSTACK_WEBHOOK_SIGNING_SECRET`, `MONO_WEBHOOK_SECRET`, provider mode/URLs,
    `SMTP_*`, `EMAIL_FROM`.
  - Web (build-time): `NEXT_PUBLIC_API_URL=/api/v1`.
- The BullMQ worker cannot run on Vercel: host it on Railway/Render.
- **Migrations**: production Vercel builds of the API run `prisma migrate deploy`
  automatically (`apps/api/scripts/migrate-on-build.mjs`, decision logic in
  `apps/api/src/migrate-policy.ts`). It only runs when `VERCEL_ENV=production` and
  a database URL (or integration alias) is set; set `SKIP_DB_MIGRATE=1` to opt
  out. Other environments and CI never migrate. A fresh database previously
  failed every request with `The table public.users does not exist` (P2021).
  Manual fallback: `pnpm --filter @paysplit/api db:deploy` with the unpooled URL.
- **pnpm**: the lockfile is written by pnpm 12.26.0 (multi-document format);
  pnpm 10 reports `ERR_PNPM_BROKEN_LOCKFILE`. The root `packageManager` field
  pins it. Web component tests need the workspace packages built first
  (`pnpm typecheck` does this) and now run in CI.

## 5. Test suites & commands

- Root unit/property: `pnpm test` (Vitest, includes packages and apps `*.test.ts`).
- Coverage gate: `pnpm test:cov`.
- Web component tests (jsdom): `pnpm --filter @paysplit/web test`
  (config `apps/web/vitest.config.ts`, setup `apps/web/src/test/setup.ts`).
- API integration: `pnpm --filter @paysplit/api test:int` (needs compose Postgres).
- Worker integration: `pnpm --filter @paysplit/worker test:int`.
- E2E: `pnpm --filter @paysplit/web test:e2e` (Playwright; boots next start +
  API dist + fake-provider dist; needs ports 3000/4000/4010 free and Postgres up).
- Static: `pnpm lint`, `pnpm typecheck`, `pnpm format:check`; load smoke: `pnpm load:smoke`.
- **Always rebuild before E2E** (`pnpm build` or targeted builds): E2E runs from
  built output and stale `dist`/`.next` caused hours of debugging once.

## 6. Web UI port status (reference → Next)

Ported and committed (all from the reference):

- Design tokens (`globals.css` @theme, animations), `lib/utils.ts` (cn),
  `lib/money.ts` (+ its tests), `lib/use-dialog.ts`.
- UI primitives: `button`, `form-input`, `switch`, `otp-input`, `money-input`,
  `avatar`, `combobox`, `form-select`, `form-alert`, `corner-dialog`,
  `pay-split-logo`.
- Screens/features: landing page (hero image asset!), login page, forgot-password
  flow (route wired), welcome page, auth layout modal, sign-out dialog,
  `not-found` screen, password rules.
- **Signup flow**: `signup`, `verify-email` and `set-password` pages, with the
  matching API change (signup takes first/last name + email only, the OTP is
  emailed, `verify-otp` returns a 15-minute setup token, `POST /auth/set-password`
  activates the account and returns the session). Phone is now optional on the
  user and is collected later in profile setup.
- **KYC stepper** at `/kyc`: `KycStepperSidebar`, `ProfileBasicsStep`,
  `IdentityVerificationStep`, `LivenessStep`, `IdentityApprovedModal`, `KycPage`.
  Adapted to our API: Nigeria-only (no international ID path), phone saved via
  settings, liveness without uploading the selfie, and `/onboarding` skips to
  the bank steps once KYC is approved.
- **Setup checklist + salary account** at `/setup`: `SetupWizardPanel`,
  `SetupStepper`, `WizardSteps`, `IncomeStep`, `RecipientStep`, `RuleStep`,
  `WalletStep`, `StepFooter`, `AccountDetailsDialog`, `SimulateCreditForm`.
  Adapted to our API: payday saved via settings, checklist derived from
  settings/wallets/beneficiaries/split-rules, wallet category enums, bank-link
  account resolution, bps for percentage rules, and simulate credit through
  `POST /cycles/run-now`. Added `api.splitRules`, `api.createSplitRule`,
  `api.salaryAccount`, `api.provisionSalaryAccount`.
- **Dashboard** at `/dashboard`: `DashboardHero`, `SummaryCards`,
  `CashFlowChart`, `SalaryPartitionCard`, `DashboardWalletsCard`,
  `RecentActivityCard`, `NotificationStack`, `Onboarding`. Composed from the
  existing endpoints (no dashboard API exists); notifications are derived from
  recent transactions; the salary balance shows "—" because the API returns
  none; the chart is hand-built SVG/CSS.
- **Admin login** at `/admin/login`: the reference admin sign-in design with
  our required authenticator-code (MFA) field; stores the admin token and
  opens the console.
- **Admin console**: the Talent Nation reference only has the sign-in screen,
  so the console was borrowed from the other PaySplit implementation
  (`github.com/olareign/paysplit`, cloned as a read-only reference): shell with
  Overview, Users, Cycles, Payouts, Salary pay-ins, Reconciliation and
  Settings (kill switch + sign-out), adapted to our admin API. User detail,
  KYC decisions and admin password change are left out (no endpoints).
- **Cleanup (partial)**: `/onboarding` now only links the salary account and
  authorizes the direct debit; the duplicated KYC steps were removed because
  KYC lives at `/kyc`.
- **Money features**: wallets (`/wallet`, `/wallet/[id]`, form and move-funds
  modals), beneficiaries (`/beneficiaries`, `/beneficiaries/[id]`, form modal),
  the destinations page (`/destinations`) and the split-rule form modal.
  Adapted to our API: client-side pagination, wallet/beneficiary activity
  derived from transactions, categories from shared enums; wallet accents,
  linked rules and next-split dates are derived where possible and otherwise
  omitted (documented in the ported code).
- **Split rules & transactions**: `/split-rules` (rules table with pause,
  resume, edit and delete, plus the allocation summary) and `/transactions`
  (table, details drawer, export statement, receipt). Adapted: the summary is
  derived from the rules plus the plan's salary baseline, search and paging are
  client-side, and the cursor feed is loaded newest-first.
- **Profile & notifications**: `/profile` (personal details, income settings,
  notification settings, sidebar) with `/settings` redirecting there, and the
  header `NotificationsMenu`. Adapted: names are read-only, only the phone
  saves, the notification feed is derived from transactions, and security/
  appearance/photo sections are omitted for lack of endpoints.

Still to finish (queue):

1. **Mobile layouts** per the mobile frames (Figma node 1:9): a dedicated
   phase with 9 sections and 80+ frames - see the port plan.
2. Retire the remaining superseded hand-built components and keep the
   Playwright journeys green.

## 7. Operational gotchas (learned the hard way)

- **pnpm on this Windows machine** was installed manually; the native binary
  shim had to be exposed as `%APPDATA%\npm\pnpm.exe`.
- **PowerShell 5.1**: `Set-Content -Encoding utf8` writes a BOM - it has corrupted
  `package.json` before. Prefer the editor tools, or strip BOMs
  (`[System.IO.File]::WriteAllBytes` with `UTF8Encoding($false)`).
  Use `[System.IO.File]` APIs instead of `Get-Content -Raw` where unsupported.
- **SWC is unusable here** (Application Control blocks its native binary): NestJS
  DI uses explicit `@Inject(...)` tokens so no decorator metadata is needed.
- **Prisma client duplicates**: each workspace package may resolve its own
  `@prisma/client` instance; run `prisma generate` from each package that needs
  new models (the worker uses raw SQL for `system_settings` to avoid this).
- **Docker Desktop** must be running for Postgres/Redis (`ECONNREFUSED` in tests
  usually means the engine stopped - start Docker Desktop and
  `docker compose -f infra/docker-compose.yml up -d postgres redis`).
- **Ports 3000/4000/4010** must be free before E2E (stop compose app containers
  or leftover node servers).
- **Memory pressure** on this machine can crash `tsc`/`next build`
  ("paging file too small", V8 OOM). Retry, build with lower concurrency, or
  rely on Vercel for the full build.
- Our tsconfig sets `noUncheckedIndexedAccess`; reference code often needs a
  default on destructured values when ported.
- The fake provider is for local/CI only; never deploy it or bind it on Vercel.

## 8. Git state at handoff

Working tree clean (only untracked local `opencode.jsonc`, which is ignored by
Prettier and must not be committed). Everything is pushed to `origin/main`;
Vercel auto-deploys on each push to main.

## Real-mode provider setup (Vercel env)

- **Dojah (BVN/NIN + liveness)**: `DOJAH_APP_ID`, `DOJAH_SECRET_KEY`, `DOJAH_WEBHOOK_SECRET`; optional `DOJAH_BASE_URL` (defaults to `https://sandbox.dojah.io`; use `https://api.dojah.io` only with live keys). Sandbox test values: BVN `22222222222`, NIN `70123456789`. Provider failures return 503, never a bare 500. Liveness is finished asynchronously: the Dojah widget result arrives at `POST /api/v1/webhooks/dojah` (`x-dojah-signature` = HMAC-SHA256 of the raw body with the webhook secret, or `x-dojah-signature-v2` = SHA-256 of the API secret key). The widget must be started with our verification reference as `metadata.reference`; the web widget embed is not built yet, so liveness stays `in_review` until it is.
- **Paystack webhooks**: `POST /api/v1/webhooks/paystack`. `PAYSTACK_WEBHOOK_SIGNING_SECRET` (`whsec_...`) verifies `Paystack-Signature` (`t=<unix>,v1=<keyId>:<hex>`); `PAYSTACK_SECRET_KEY` is needed only for the deprecated `X-Paystack-Signature`. In production a missing secret returns 503 instead of falling back to a dev default (same for `DOJAH_WEBHOOK_SECRET`, `MONO_WEBHOOK_SECRET`).
- **Email**: messages are branded HTML plus plain text (`renderEmail` in `packages/shared`), with `Auto-Submitted` headers and optional `EMAIL_REPLY_TO`. Inbox placement depends on a sending domain with SPF, DKIM and DMARC; Gmail SMTP from a free address will keep landing in spam.

- **Package builds always re-emit.** `shared`, `providers` and `ledger` delete `dist/.tsbuildinfo` before `tsc`, because Vercel restores `dist` from the previous deployment's cache and an incremental `tsc` then left stale `.d.ts` files, so the API failed to compile against new exports.
- **Stale workspace copies in the Vercel cache.** `materialize-deps.mjs` turns `apps/api/node_modules/@paysplit/*` into real copies, and Vercel restores them from the previous deployment's cache, so `tsc` compiled the API against old package output. The API build now starts with `scripts/relink-workspace.mjs`, which turns those copies back into symlinks to `packages/*`.
