# PaySplit — Technical Q&A

A comprehensive interview-style question bank about PaySplit: the product, the
architecture, every major tool choice, and the reasoning behind it. Answers are
written to be simple to explain out loud but technically precise.

> **Status note (Dec 2026):** backend milestones M0–M2 and the M3 web app
> are implemented and tested. Detection layers (M5), hardening/admin (M4) and
> deployment (M6) are in progress. Answers distinguish what exists today from
> what is planned.

---

## 1. Product & Problem

### Q1.1 What is PaySplit?

PaySplit is a Nigerian fintech web app that automatically splits a user's salary
every pay cycle. The user defines rules once ("10% to savings, ₦100,000 to
Mother, ₦50,000 to my brother"), and on payday PaySplit debits only the total
those rules need from the salary account, pays each destination, and records
every movement in a double-entry ledger.

### Q1.2 Who are the users?

- **Salaried Sola (primary):** a salaried Nigerian who supports family and wants
  to save before spending.
- **Family recipient (secondary):** receives transfers; never logs in.
- **Operator/admin (internal):** monitors cycles, retries payouts, reconciles
  the ledger and operates the kill switch.

### Q1.3 What problem does it solve?

Splitting pay by hand every month is repetitive, easy to forget, and leaves no
clear record. Money intended for savings is often spent first. PaySplit moves
the intended portions first and keeps an auditable record.

### Q1.4 Walk through the ₦600,000 example.

Rules: 10% to destination A, ₦100,000 to Mother, ₦50,000 to Brother, ₦200,000 to
Savings. On a ₦600,000 salary: A gets ₦60,000, Mother ₦100,000, Brother ₦50,000,
Savings ₦200,000. PaySplit debits **₦410,000 plus provider fees** and leaves
**₦190,000** untouched in the user's own bank account.

### Q1.5 What does "minimal custody" mean here?

PaySplit never holds a user balance or runs a wallet. It pulls only the
allocated total from the user's account via a Direct Debit mandate and routes it
straight to external destinations. Funds are in transit for minutes, not parked
with us. This reduces licensing exposure (a PSSP licence cannot hold customer
funds) but still needs legal sign-off before live money.

### Q1.6 What is out of scope for v1?

Custodied wallets, interest-bearing savings, real-money operation, mobile apps,
multi-currency, bill payments, lending, and international transfers. Bank-feed
salary detection is delivered in layers rather than being a hard v1 dependency.

### Q1.7 How does salary detection fit in?

Detection only decides **when** to start a cycle; it never overrides safety
guards. Layer 1 (v1) is a user-declared payday window plus a balance check.
Layer 1.5 adds rule-based scoring, redacted LLM narration scoring, and a
confirm-first-salary flow. Layer 2 (v2) uses Mono Connect bank feeds. All layers
sit behind a `SalaryDetector` interface.

### Q1.8 How does the rules detector score a credit?

It normalizes the narration into a payer fingerprint (lowercase words, digits
and generic words like "transfer"/"salary" removed) and adds weighted signals:
amount above minimum (0.15), amount within ±15% of expected (0.30), posted
inside the payday window (0.25), payer already confirmed (0.20), and payer seen
last month (0.10). A score of 0.5 or more is a salary candidate.

### Q1.9 How does the confirm-first-salary flow work?

A medium-confidence credit is stored as an income event with status
`pending_confirmation`. The user confirms or rejects it through
`POST /income-events/:id/confirm|reject`. Confirming stores the payer
fingerprint in `income_sources`, so the next credit from that payer scores
higher and can reach the High tier. High tier also requires a high score _and_
a confirmed payer, because a false positive moves money.

### Q1.10 How does the LLM scorer work, and why can't it move money alone?

It sends only redacted data to the model (the narration with emails, phone
numbers, identity and account numbers masked, plus amount, date and expected
salary), asks for strict JSON, and validates the reply with Zod. A timeout over
3 seconds, a provider error or invalid JSON falls back to the rules result. The
composite detector blends rules and LLM scores with the rules score as a floor,
and the High tier still requires a confirmed payer fingerprint, so an LLM
hallucination alone can never auto-start a cycle.

---

## 2. Money Correctness

### Q2.1 Why integer kobo?

₦1 = 100 kobo. Storing money as integer kobo (PostgreSQL `bigint`) eliminates
floating-point drift: `0.1 + 0.2 !== 0.3` in IEEE-754, which is unacceptable when
moving money. Every amount in the database, API and business logic is an
integer number of kobo.

### Q2.2 Why basis points for percentages?

Basis points (bps) are percentages scaled by 100: `10.00% = 1000 bps`,
`100% = 10000 bps`. They keep percentages as integers too, so no float ever
enters a calculation, and they support two decimal places of percentage
precision.

### Q2.3 How do you round percentage allocations?

`desiredKobo = floor(incomeKobo × bps / 10000)`. Rounding down means the
fractional kobo remainder stays in the user's account, never over-allocating.

### Q2.4 Why is floating point forbidden?

Because money arithmetic must be exact and reproducible. Floats lose precision
for common decimal values and can make two runs of the same allocation differ.
The rule is enforced by review, integer-only APIs, and BigInt-based helpers.

### Q2.5 How do fees work?

The user pays provider fees on top of payouts, so recipients receive the exact
intended amount. `feeFor(amountKobo)` returns the payout fee per transfer and
`debitFeeKobo` the single direct-debit fee. `totalDebitKobo = payouts + fees +
debit fee (only if at least one payout is funded)`.

### Q2.6 How do you prevent integer overflow?

JavaScript numbers are only exact up to 2^53−1. `packages/shared` validates every
amount with `Number.isSafeInteger` and throws `MoneyError` on overflow in
`addKobo`/`subKobo`/`sumKobo`. Large multiplications use `BigInt` internally
(for example basis-point math) and convert back only when the result is safe.

### Q2.6b What happens to the fractional kobo?

It is simply not allocated: it stays in the user's bank account. The remainder
is `incomeKobo − totalDebitKobo` and is reported in the allocation output.

---

## 3. Allocation Engine

### Q3.1 How does `allocate()` work end to end?

1. Compute `spendable = income − keepMinimum − debitFee`.
2. Compute each rule's desired amount (percent of income, or a fixed amount).
3. Sort rules by priority, then creation time, then id (fully deterministic).
4. Fund each rule in order: fully if it fits, otherwise reduce to the largest
   affordable amount (or skip, per policy).
5. Sum payouts, fees and the debit fee into `totalDebitKobo`.

### Q3.2 What is shortfall handling?

When income cannot fund every rule, each rule has an `on_shortfall` policy:
`reduce` (default) funds the largest affordable amount at or above the provider
minimum; `skip` funds nothing. Higher-priority rules are funded first.

### Q3.3 Why priority order?

Because the user decides what matters most. Under a short salary, the user may
prefer Mother to be paid before savings is topped up. Priorities are unique
integers `1..N`.

### Q3.4 How do you find the largest affordable payout?

With `reduce`, we binary-search `a` in `[minPayout, desired − 1]` for the largest
value satisfying `a + feeFor(a) <= remaining`. Binary search is valid because
`a + feeFor(a)` is assumed non-decreasing for real fee schedules (documented as
assumption A-003).

### Q3.5 Which invariants are property-tested?

With `fast-check`: debit never exceeds `income − keepMinimum`; every payout is
between zero and its desired amount; identical inputs produce identical outputs;
lower-priority rules are not funded while a higher-priority `reduce` rule is
short; and increasing income never decreases a payout for all-`reduce` plans.

### Q3.6 Why use BigInt inside `applyBps`?

`incomeKobo × bps` can exceed 2^53 even when the result is safe. `BigInt`
multiplication and division are exact, then the result converts back to a safe
integer. It is the same formula, just without float error.

### Q3.7 What is a monotonicity invariant and why care?

It states that something never gets worse as an input improves: more income
should never reduce a rule's payout. It catches order-dependent or rounding
bugs that example-based tests miss. Note: the PRD invariant is only fully true
for all-`reduce` plans (documented as A-004).

### Q3.8 What does `keepMinimumKobo` do?

It reserves part of the income that must remain in the user's account, so
`spendable` shrinks by that amount. It protects users who want a minimum buffer
left behind.

---

## 4. Ledger

### Q4.1 Why double-entry?

Every movement is recorded twice (a debit and a credit), so the books always
balance and mistakes surface as imbalances instead of silently corrupting
balances. It is the standard for financial systems and gives an auditable trail.

### Q4.2 What accounts exist?

- `provider:balance` — clearing balance at the payment provider
- `ext:user_bank:<userId>` — memo for the user's external bank account
- `ext:dest:<destinationId>` — memo for an external payout destination
- `exp:provider_fees` — fee expense

### Q4.3 Why signed amounts summing to zero?

Each entry is a signed `bigint` (positive = debit, negative = credit), so
"balanced" is simply `SUM(amount_kobo) = 0` per transaction. It is easy to
enforce and impossible to misinterpret.

### Q4.4 How is zero-sum enforced?

In PostgreSQL itself: a deferred constraint trigger on `ledger_entries`
re-checks the transaction total at commit. Application code cannot bypass it,
even with raw SQL.

### Q4.5 Why a deferred constraint trigger?

A transaction is posted entry by entry. An immediate check would fail after the
first entry. A `DEFERRABLE INITIALLY DEFERRED` constraint trigger runs at commit,
when all entries of the transaction exist.

### Q4.6 How are mistakes corrected?

Entries are append-only. You never UPDATE or DELETE; you post a reversing
transaction. Permissions on the ledger tables are revoked from application
roles (the owner can still bypass, so production uses a non-owner role).

### Q4.7 What is `provider:balance` and why must it clear?

It tracks money currently sitting with the payment provider. When a cycle is
terminal, everything debited must have been paid out, freed as fees, or
refunded, so the cycle's net provider balance must be zero. The reconciler
flags any non-zero terminal cycle.

### Q4.8 What is `idempotency_key` for?

Each ledger transaction has a unique key (for example `debit:<debitId>`), so a
retried job cannot post the same economic event twice. The unique constraint is
the safety net.

---

## 5. State Machines

### Q5.1 Why model state machines explicitly?

Money-moving workflows have strict legal orderings. An explicit table of
allowed transitions makes illegal moves impossible to express accidentally,
keeps the PRD and code aligned, and is directly testable.

### Q5.2 How do guards work?

Some pairs `(from, event)` have several outcomes depending on context, e.g.
`cancel_window --execute-->` is `debiting` when the balance is sufficient and
`awaiting_income` otherwise. Rules carry a guard name, and the caller passes the
guard it evaluated. Ambiguous calls without a guard are rejected.

### Q5.3 What does "terminal" mean if success can be reversed?

Terminal is a completion **label**, not a graph sink. A successful payout is
terminal for cycle completion but a late `transfer.reversed` event may still
move it to `reversed`. This is documented in the payout machine.

### Q5.4 How do you prevent concurrent double transitions?

Transitions use a conditional `UPDATE ... WHERE id = ? AND status = from`. Only
one caller can win; the loser gets a conflict and retries later.

### Q5.5 Are transitions audited?

Yes. Every cycle transition writes an `audit_log` row with the before/after
state inside the same transaction as the state change.

---

## 6. Cycles & the Worker

### Q6.1 How is a cycle created?

The payday scheduler creates one cycle per `(user, period)` for users with an
active plan and mandate past the first-debit delay. The database unique
constraint `(user_id, period)` makes duplicate scheduler runs no-ops.

### Q6.2 What happens between payday and payout?

Cycle states: `awaiting_income` → `planned` → `cancel_window` → `debiting` →
`paying` → `completed` / `completed_with_issues`. The planner computes the
allocation and stores `cycle_lines`; the cancel window gives the user time to
abort; the executor performs the debit and payouts.

### Q6.3 Why a cancel window?

It is the user's last chance to stop a cycle before money moves (default 30
minutes, configurable, zero allowed). It also protects against a false salary
detection.

### Q6.4 How much is debited, and why?

Exactly `total_debit_kobo = payouts + payout fees + debit fee`. Never the whole
salary. The balance check before debiting ensures the account can cover it.

### Q6.5 How are payouts made idempotent?

Each payout row gets a unique immutable `reference` persisted **before** the
provider call. Retries reuse it. Unique constraints on `reference` prevent a
second transfer for the same economic payout.

### Q6.6 Why never regenerate a reference?

A pending NIP transfer may have actually succeeded. A new reference could pay
twice. You must query status by the original reference or retry it, never
create a new one.

### Q6.7 What happens when a payout fails?

It becomes `failed_retryable` and is retried with the same reference for 24
hours. If still failed, it becomes `refund_due` and the amount plus fee is
refunded to the user's bank account with a deterministically derived refund
reference, then `refunded`.

### Q6.8 What if a transfer is pending for hours?

Treat pending as **unknown**, not failed. Poll the provider (TSQ) every 15
minutes; after one hour it usually means NIBSS NIP delays; alert admins at
three hours. Never resend with a new reference.

### Q6.9 How does crash-resume work?

All progress is persisted in Postgres (states, references, ledger keys). On
restart the worker re-runs the same idempotent steps: conditional state
updates, existing debit/payout rows, and unique ledger keys turn repeats into
no-ops. Integration tests re-run a completed cycle and assert no duplicates.

### Q6.10 What is BullMQ used for?

Durable background jobs on Redis: the payday scheduler tick, executor tick,
payout retries, daily reconciliation and notification dispatch. Jobs survive
crashes and can be retried, unlike timers in a web process.

### Q6.11 What does daily reconciliation do?

It compares local payout state against the provider: heals a provider-success
that is locally pending, handles provider reversals, and flags mismatches for
admins. It also checks every terminal cycle's provider balance in the ledger is
zero.

### Q6.12 What if the balance is insufficient at execute time?

The cycle returns to `awaiting_income` (retrying until the window ends) and no
debit is made. The user can top up or cancel.

---

## 7. Webhooks & Idempotency

### Q7.1 Why verify the raw body?

Signatures are computed over exact bytes. Parsing JSON first and re-serializing
can change whitespace or key order and break verification. The Fastify adapter
keeps `request.rawBody` when the app is created with `{ rawBody: true }`.

### Q7.2 How do you verify Paystack signatures?

Prefer the timestamped `Paystack-Signature` (`HMAC-SHA512(secret, "<t>.<body>")`
with a 300-second tolerance); fall back to the deprecated
`X-Paystack-Signature` (HMAC-SHA512 of the raw body).

### Q7.3 Why a timestamp tolerance?

Without it, a captured valid webhook could be replayed forever. A 300-second
window limits replay while allowing clock skew.

### Q7.4 Why constant-time comparison?

A naive string comparison leaks timing information that can help an attacker
guess a valid signature byte by byte. `crypto.timingSafeEqual` compares in
constant time.

### Q7.5 How do you deduplicate webhooks?

`provider_events` has `UNIQUE(provider, event_id)`. Because providers don't
guarantee a per-delivery event id, the event id is the SHA-256 of the exact raw
body: a retried delivery is byte-identical and deduplicated. Duplicates return
200 without reprocessing.

### Q7.6 Why is the Mono webhook only a trigger?

Mono authenticates with a plain-text secret header and has no body signature, so
the body is not trustworthy. We store it as a signal and fetch the real data
from the bank-data API.

### Q7.7 How do you handle out-of-order events?

State transitions are validated against the state machine and current DB state,
and provider status is re-verified before advancing money-related state. A late
"failed" after "success" cannot regress a terminal payout; the reconciler is
the source of truth.

### Q7.8 What if a webhook is forged?

The signature check rejects it with 401 before anything is stored. Tests cover
tampered bodies and wrong secrets.

---

## 8. Security & Privacy

### Q8.1 How are passwords stored?

Argon2id hashes with a per-password salt, minimum length 10, plus a
breached-password check (local denylist in fake mode; HIBP k-anonymity adapter in
real mode).

### Q8.2 How do tokens work?

Access tokens are 15-minute JWTs. Refresh tokens are opaque 32-byte random
strings, stored only as SHA-256 hashes, rotated on every use.

### Q8.3 What is refresh-token reuse detection?

Each login starts a token "family". Every refresh marks the old token used and
issues a new one in the same family. If a used/revoked token is presented again
(someone stole it), the whole family is revoked, forcing re-authentication.

### Q8.4 What are the OTP rules?

Six digits, 10-minute expiry, 5 failed attempts lock verification for 15
minutes, and at most 3 sends per 15 minutes. Codes are stored hashed.

### Q8.5 How do you stop brute force?

Per-IP sliding-window rate limits on auth routes, per-account lockout after 5
failed logins (15 minutes), OTP attempt limits, and Argon2id's cost. The IP
limiter is in-memory in v1; a Redis-backed limiter is planned.

### Q8.5b How do you protect sensitive actions?

Step-up verification (S8): adding or deleting a destination, or changing the
plan, requires a fresh OTP. `POST /auth/step-up/request` sends a code and
`POST /auth/step-up/verify` exchanges it for a 5-minute step-up token sent as
`x-step-up-token`. The token carries a `purpose: step_up` claim bound to the
user id, so it cannot be used as an access token. The web app prompts for the
code and retries the action after verification.

### Q8.6 How is sensitive data stored?

Bank account numbers and mandate authorization codes are encrypted at rest with
AES-256-GCM (`*_enc` columns) using a key from the environment/secrets manager.
Key rotation and a secrets manager are hardening tasks.

### Q8.7 How are BVN/NIN handled?

Never stored raw and never logged. Only keyed HMAC-SHA256 hashes are stored for
lookup, plus the legal name returned by the provider. Providers receive them
over TLS.

### Q8.8 What PII goes to the LLM?

Only redacted narration, amount, date and expected amount. Account numbers,
names and identity numbers are removed before the call, and output is
schema-validated with a rules fallback.

### Q8.9 How does NDPA compliance work?

Explicit consent for KYC, linking, third-party transfers and AI processing; data
minimization; export/deletion rights; retention rules; and a 72-hour breach
notification runbook. Registration/DPO are launch-gate items.

### Q8.10 What security gaps remain?

The ledger revoke is only effective for a non-owner app role, the rate limiter is
in-memory, encryption key management is basic, and admin MFA/RBAC land in M4.
First-payout confirmation for new destinations (S9) and formal log redaction
(S11) are also still pending.

---

## 9. Providers & the Fake Provider

### Q9.1 Why adapter interfaces?

Every external dependency (Paystack, KYC, bank data, SMS, email, LLM) sits
behind a TypeScript interface in `packages/providers`. Vendors can be swapped,
tests use doubles, and domain code never imports an SDK directly.

### Q9.2 Why build a fake provider?

Paystack's test mode always returns success for transfers and cannot simulate
pending, reversed or failed states deterministically. Our Fastify test double
simulates them with signed webhooks.

### Q9.3 What can it simulate?

Mandate created/active/failed with delays; charge success, insufficient funds,
declined, timeout; transfer success, pending, failed, reversed; duplicate and
out-of-order webhooks; and bank-feed credits (normal, duplicate, partial,
reversed, late).

### Q9.4 How are webhooks signed in tests?

The fake provider signs exactly like Paystack (timestamped and legacy
HMAC-SHA512 headers) and like Mono (secret header), using the same helper
functions the API verifies with.

### Q9.5 Why not just use Paystack test mode?

Because it cannot produce failure states, and failure handling (retry, refund,
pending reconciliation) is the most important part of this system to test.

---

## 7b. Testing & TDD

### Q10.1 What is RULE-001?

The project's non-negotiable TDD rule: no production code before failing tests
that define the acceptance criteria, edge cases and financial invariants, and
which fail for the expected reason.

### Q10.2 What does Red → Green → Refactor mean here?

Red: write the failing test. Green: minimal implementation to pass. Refactor:
clean up while keeping the whole suite green (lint, typecheck, tests,
coverage).

### Q10.3 What are the coverage gates?

100% branch coverage for `packages/shared` (money math, allocation, state
machines, schemas) and `packages/ledger`, enforced by Vitest thresholds. Other
packages have no hard gate but are tested.

### Q10.4 What is property-based testing and why use it?

Instead of hand-picked examples, `fast-check` generates hundreds of random inputs and
checks invariants (exact BigInt oracle, monotonicity, balance). It finds edge
cases humans forget, especially around rounding and overflow.

### Q10.5 How do integration tests work?

They boot the real Nest app against a real PostgreSQL 16 database and the fake
provider, then call the API with Fastify `inject` (no network). The worker
suite does the same for the cycle engine.

### Q10.6 Why a dedicated test database?

Tests truncate and mutate data and need the real migrations (constraints,
triggers). `paysplit_test` is created and migrated automatically by a Vitest
`globalSetup`; `TEST_DATABASE_URL` can point elsewhere (Testcontainers/CI).

### Q10.7 What is the failure-simulation gate?

Before an epic is complete, the fake-provider suite must pass duplicate
webhooks, out-of-order events, pending transfers, payout failure → retry →
refund, and worker crash-resume scenarios.

### Q10.8 What E2E tests are planned?

Playwright runs the browser journeys against the real API and fake provider.
Three journeys pass today: onboarding (signup → OTP → KYC → bank link →
mandate → dashboard), the rules builder (destination, live preview, save,
activate), and a full simulated cycle (run now → worker tick → completed
history → CSV export with balanced totals). Pause/skip/cancel and admin retry
journeys are added as those flows land.

---

## 11. Tech Stack & Tooling

### Q11.1 Why TypeScript?

Financial code benefits from static types: kobo amounts are numbers, rules are
unions, state transitions are enums, and mistakes are caught before runtime.
Strict mode is on, and shared types flow across apps and packages.

### Q11.2 Why a pnpm monorepo?

Shared domain code (money, allocate, schemas, ledger) must be identical in API,
worker, web and tests. pnpm workspaces give deterministic lockfiles, strict
dependency isolation, and fast installs; `workspace:*` links local packages.

### Q11.3 Why NestJS on Fastify?

Fastify is fast and exposes the raw request body needed for HMAC verification.
NestJS adds modules, dependency injection, guards and a clean structure for a
large domain. We avoid relying on decorator metadata by using explicit
`@Inject()` tokens, so tests run without SWC.

### Q11.4 Why Prisma?

Type-safe queries generated from a single schema, forward-only SQL migrations,
and the ability to hand-write custom SQL (deferred trigger, partial indexes)
inside migrations. Prisma 7 uses the query compiler with a `pg` adapter.

### Q11.5 Why PostgreSQL 16?

ACID transactions, `bigint`, partial unique indexes (one active plan per user),
`jsonb`, deferred constraint triggers, and strong locking. It is the system of
record, including the ledger.

### Q11.6 Why Redis + BullMQ?

Durable jobs need a fast broker with persistence and retries. BullMQ gives
repeatable schedulers, backoff, and crash-safe job processing. Redis also serves
rate limits and caches in later work.

### Q11.7 Why Zod?

One schema definition validates API payloads on the server and forms on the
client, with TypeScript inference. It lives in `packages/shared` so both sides
enforce the same rules.

### Q11.8 Why Vitest + fast-check?

Vitest is fast, TypeScript-native and integrates with V8 coverage; fast-check
adds property-based testing for money invariants. Together they fit the
Red-Green-Refactor loop.

### Q11.9 Why Next.js App Router?

Server Components keep heavy client libraries out of the bundle, nested layouts
persist dashboard state, and Suspense gives granular loading states. It also
deploys cleanly on Vercel.

### Q11.10 Why Tailwind + shadcn/ui?

Utility-first CSS with accessible, composable components you own in the repo
(no black-box UI library). It gives a trustworthy fintech look quickly.

### Q11.11 Why React Hook Form + TanStack Query?

RHF uses the same Zod schemas as the API with minimal re-renders. TanStack Query
handles server state, polling for mandate/cycle transitions, caching and
invalidation.

### Q11.12 Why Docker Compose?

It guarantees the same Postgres 16, Redis 7 and service wiring on every machine
and in CI. App containers are placeholders until the real frameworks are
packaged for deployment.

### Q11.13 Why GitHub Actions?

Every PR runs lint, typecheck, tests and build so a red pipeline blocks merge,
enforcing the TDD gates.

### Q11.14 Why no SWC?

SWC would only be used to emit decorator metadata under Vitest. The machine's
Application Control policy blocks its native binary, and we don't need it:
explicit `@Inject()` tokens make DI metadata-free, and esbuild handles the
decorators themselves.

### Q11.15 Why an in-memory rate limiter?

It keeps v1 dependency-free and testable behind a `RateLimiter` class. It is
per-process, so a Redis-backed implementation is planned for multi-instance
deployments.

---

## 12. Architecture

### Q12.1 What are the package boundaries?

- `packages/shared` — pure domain: money, allocation, state machines, schemas,
  templates, encryption. No I/O.
- `packages/ledger` — pure double-entry posting helpers.
- `packages/providers` — adapter interfaces and HTTP implementations.
- `apps/api` — NestJS HTTP API and webhook receivers.
- `apps/worker` — BullMQ processors and the cycle engine.
- `apps/fake-provider` — Fastify provider test double.
- `apps/web` — Next.js UI.
- `packages/config` — shared TS/ESLint/Prettier config.

### Q12.2 Where does business logic live?

In `packages/shared` and `packages/ledger` as pure functions with tests.
Controllers and workers stay thin: validate, load, call domain code, persist.

### Q12.3 What is the atomic state + ledger rule?

Every money-moving state transition executes in one PostgreSQL transaction with
its balanced ledger rows. Either both commit or neither does, so state can never
claim money moved when it didn't.

### Q12.4 How do apps communicate?

The web calls the API over HTTPS with JWTs. The API writes Postgres and enqueues
BullMQ jobs in Redis. The worker consumes jobs, calls providers and writes the
same database. Webhooks come back into the API.

### Q12.5 Why UUIDv7?

Time-ordered UUIDs keep B-tree indexes efficient (inserts stay at the end) while
remaining globally unique and non-guessable enough for external ids. Prisma
generates them client-side with `uuid(7)`.

---

## 13. Operations

### Q13.1 What environments exist?

`local` (compose + fake provider), `staging` (fake or Paystack test keys), and
`production-demo` (Paystack test keys, no real money). Live money is gated by
M7 sign-offs.

### Q13.2 What are the CI gates?

Install, lint, typecheck, unit/property tests with coverage, build; integration
suites and E2E gates run as the apps mature. Dependency and secret scanning are
planned in M4 hardening.

### Q13.3 How do migrations work?

Forward-only SQL applied before the new app version starts (`prisma migrate
deploy`). Custom SQL lives in normal migration folders, so triggers and indexes
are versioned with the schema.

### Q13.4 What about observability?

Structured JSON logs, correlation ids per request/job, cycle timelines in the
admin console, and Sentry/Better Stack planned for M4–M6.

### Q13.5 What about backups?

Daily Postgres backups with 14-day retention and a tested restore before launch
(production-demo). Local data is disposable.

### Q13.6 What load testing exists?

`pnpm load:smoke` starts the API and fake provider and hammers a read endpoint
with 100 concurrent virtual users for 10 seconds, reporting p50/p95/p99 and RPS
and failing if p95 exceeds the 400 ms budget (N1). A recorded run on the
development machine: 15,574 requests, 0 errors, ~1,557 req/s, p50 53 ms,
p95 123 ms, p99 190 ms.

### Q13.7 How is the app deployed?

One Vercel project using services and shared routing: the Next.js web app is
public at `/` and the NestJS API is public under `/api` (`API_PREFIX=api/v1`
plus `NEXT_PUBLIC_API_URL=/api/v1` keep code and public paths in agreement).
There are no service bindings in production: the fake provider is a test double
used only locally and in CI, while real providers are external APIs configured
through environment variables. The BullMQ worker cannot run on Vercel (it is a
long-lived consumer), so it runs on a container host with managed Postgres and
Redis; migrations run before deploy.

### Q13.8 How are emails sent?

Gmail SMTP through nodemailer in real mode (`smtp.gmail.com`, app password from
the environment) and the fake provider's HTTP inbox in fake mode. The adapter
sits behind `EmailProvider`, so delivery failures are recorded and never block
money movement.

---

## 14. Compliance & Risk

### Q14.1 Is this holding customer funds?

It is designed not to: debit only the allocated total, route it immediately to external destinations, and never keep a wallet. Whether a regulator agrees is exactly what the legal opinion in M7 must answer.

### Q14.2 What CBN licensing applies?

A Payment Solution Service Provider (PSSP) licence cannot hold funds or issue wallets. A debit-then-payout flow may still be treated as money movement, so legal review decides between a licence or a licensed-partner arrangement.

### Q14.3 What KYC is required?

Electronic verification of BVN and NIN against NIBSS/NIMC records through a KYC provider, with legal-name matching and no raw identifier storage.

### Q14.4 What NDPA obligations apply?

Lawful basis and consent, data minimization, export/correction/deletion rights, retention limits, DPO/registration if thresholds apply, and 72-hour breach notification.

### Q14.5 What about mule/fraud risk?

A mandate is only created from the user's own verified account; destinations need confirmation; caps per cycle and per recipient, step-up auth and next-cycle rule changes limit abuse from hijacked sessions.

---

## 15. Status & Roadmap

### Q15.1 What is implemented today?

Monorepo, CI, compose stack; shared money/allocation/state-machine/schema
packages; DB schema with ledger trigger; ledger postings; provider interfaces and
fake provider; Nest auth, KYC, banking/mandates, destinations/plans, cycles and
webhook receivers; worker scheduler/executor/retry/refund/reconciliation; SMS and
email notification pipeline.

### Q15.2 What is next?

The Next.js web app (M3), then hardening/admin (M4), layered detection (M5) and
deployment/demo (M6).

### Q15.3 What is not real yet?

No real money, no real Paystack/KYC/Mono credentials, no LLM calls, no web UI,
no admin console, and no live deployment. Everything runs against the fake
provider in test mode.

### Q15.4 What would you improve first?

Replace the in-memory rate limiter with Redis, run integration tests in
Testcontainers for isolation, enforce a non-owner DB role for the ledger, and
add observability (Sentry/tracing) before any pilot. The OpenAPI document is
generated from the Nest route table (`docs/openapi.json`), so annotating
request/response schemas per endpoint is the next documentation improvement.
