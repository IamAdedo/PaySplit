# AGENTS.md — PaySplit AI Coding Agent Execution Playbook

You are building **PaySplit** end to end according to `PaySplit_PRD.md`. Read `PaySplit_PRD.md` completely before writing code. Cite requirement IDs (`A1`, `C3`, `D5`, `S7`, `N3`, `RULE-001`) and task IDs (`T0.1`–`T6.2`) in commit messages and pull request summaries.

---

## 1. Non-Negotiable Engineering Invariants

1. **RULE-001 — Strict Test-Driven Development (Red $\rightarrow$ Green $\rightarrow$ Refactor):**
   * **Never write production code before writing failing automated tests** for the task you are implementing.
   * Follow the exact cycle on every task:
     1. **RED:** Create/update unit, property, integration, or E2E tests covering happy paths, edge cases, and failure modes. Run tests and verify they fail for the right reason.
     2. **GREEN:** Write the minimum clean production code required to pass the tests.
     3. **REFACTOR:** Clean up duplication, improve naming/types, and re-run the full test suite (`pnpm test`, `pnpm lint`, `pnpm typecheck`).
   * **Coverage Gates:** `packages/shared` (allocation engine, money math, state machines) and `packages/ledger` require **100% branch coverage** and passing `fast-check` property tests.
2. **Integer Kobo Only (Zero Floats):**
   * Store and compute all monetary values as integer kobo (`1 NGN = 100 kobo`, PostgreSQL `bigint`).
   * Store percentages as integer basis points (`10.00% = 1000` bps).
   * Never use `number` floating-point division without explicit `Math.floor` integer rules defined in PRD Section 6.1–6.2.
3. **Immutable References & Idempotency:**
   * Persist unique provider references (`debits.reference`, `payouts.reference`) **before** making external provider calls.
   * **Never regenerate a reference on retry.** Pending NIP transfers must be reconciled via status query or retried with the original reference.
   * Deduplicate all incoming webhooks via `UNIQUE(provider, event_id)` in `provider_events` and verify signatures on raw request bytes using constant-time comparison.
4. **Atomic State + Ledger Posting:**
   * Every money-moving state transition must execute inside a single PostgreSQL transaction alongside its balanced `ledger_transactions` and `ledger_entries` rows (`SUM(amount_kobo) = 0`).
5. **Adapter-First Integrations:**
   * Never call Paystack, KYC, SMS, Email, Mono, or LLM SDKs directly from domain or controller code. Always code against interfaces in `packages/providers` and implement/test against `apps/fake-provider` first (`PROVIDER_MODE=fake`).
6. **Security & Privacy:**
   * Never commit secrets or log raw BVN, NIN, bank account numbers, authorization codes, or JWTs.
   * Redact all personal identifiers before sending transaction narrations to any LLM endpoint.

---

## 2. Monorepo Boundaries & Architecture Rules

* `packages/shared`: Pure TypeScript domain logic (kobo/bps utilities, `allocate()`, state machines, Zod schemas). **Zero I/O, zero database or HTTP imports.**
* `packages/ledger`: Double-entry ledger posting helpers and balance assertions.
* `packages/providers`: Adapter interfaces + real & fake implementations (`PaymentProvider`, `KycProvider`, `BankDataProvider`, `SmsProvider`, `EmailProvider`, `LlmProvider`).
* `apps/api`: Thin NestJS (Fastify) controllers, Zod validation pipes, auth guards, raw-body webhook ingestion, OpenAPI generation.
* `apps/worker`: BullMQ job processors (payday scheduler, cycle executor, payout dispatcher, 24h retry/refund worker, daily reconciler, notification dispatcher).
* `apps/fake-provider`: Standalone Fastify test-double server simulating Paystack, KYC, and bank feeds with signed webhooks and failure injection endpoints.
* `apps/web`: Next.js (App Router) + TypeScript + Tailwind CSS + `shadcn/ui` + React Hook Form + Zod + TanStack Query.

---

## 3. Task Execution Protocol

1. **Respect Dependency Order:** Do not start task `Tx.y` until all tasks listed in its `Depends on` column (PRD Section 11) are implemented and green.
2. **Test Verification Commands:**
   * Unit & Property tests: `pnpm --filter @paysplit/shared test` and `pnpm --filter @paysplit/ledger test`
   * Integration tests (Postgres + Redis via Testcontainers): `pnpm --filter @paysplit/api test:int`
   * E2E tests (Playwright): `pnpm --filter @paysplit/web test:e2e`
   * Full workspace check: `pnpm lint && pnpm typecheck && pnpm test`
3. **Ambiguity Handling:** If any requirement in `PaySplit_PRD.md` is ambiguous, do not invent provider behavior—document the assumption in `docs/assumptions.md` and ask for confirmation when blocked.
4. **Task Completion Checklist:** Before marking any task complete:
   * [ ] Failing tests were written first (TDD Red phase verified).
   * [ ] All unit, integration, and E2E tests pass (TDD Green & Refactor verified).
   * [ ] `pnpm lint` and `pnpm typecheck` exit with `0`.
   * [ ] No secrets or unredacted PII exist in code, tests, or logs.
   * [ ] Provide a concise summary of changes, requirement IDs satisfied, and any remaining items.
