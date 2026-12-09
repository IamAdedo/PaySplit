# Assumptions Log

Decisions taken where the PRD is ambiguous or silent. Each entry records the
assumption, its rationale, and the PRD area it affects.

## A-001 — `allocate()` returns lines in funding order

**Area:** PRD §6.2 (allocation engine)
The PRD does not specify the order of `AllocationOutput.lines`. The engine
returns lines sorted exactly as they are funded: `priority ASC`, then
`createdAt ASC`, then `id ASC`. This makes the output deterministic regardless
of the input array order and matches execution order for previews and receipts.

## A-002 — `desiredKobo` is always computed, even when nothing is spendable

**Area:** PRD §6.2, algorithm step 1
When `spendable <= 0`, the PRD says to return all lines skipped with
`payoutKobo: 0` and `feeKobo: 0` but does not say whether `desiredKobo` is
populated. The engine always computes `desiredKobo` so previews can show what
each rule wanted even when the cycle cannot fund anything.

## A-003 — `feeFor` is assumed monotone non-decreasing

**Area:** PRD §6.2, algorithm step 4 (`reduce` branch)
Finding the largest affordable amount uses binary search, which is only
correct when `a + feeFor(a)` is non-decreasing in `a`. All real provider fee
schedules (flat, tiered, small percentage) satisfy this. Fees returned by
`feeFor` are validated as non-negative safe integer kobo on every call.

## A-004 — Income monotonicity holds for all-`reduce` plans

**Area:** PRD §6.2, mandatory property invariant 5
"Increasing income never decreases any rule's payout" does not hold for
`onShortfall: 'skip'` rules: a higher-priority skipped rule can flip from
skipped to fully funded as income rises and starve a lower-priority rule.
The property is therefore tested for plans where every rule uses `reduce`
(with `minPayoutKobo > 0`), which is the intended default behaviour.

## A-005 — `minPayoutKobo` must be positive

**Area:** PRD §6.2 (`minPayoutKobo?: number`)
A provider minimum transfer of zero is not meaningful and would allow
zero-kobo "reduced" payouts, so the engine rejects `minPayoutKobo <= 0`.
The default remains 10,000 kobo (NGN 100).

## A-006 — Debit fee is only charged when at least one payout is funded

**Area:** PRD §6.2, algorithm step 5
`totalDebitKobo` includes `debitFeeKobo` only when `totalPayoutKobo > 0`,
exactly as specified; a cycle with nothing funded never debits the debit fee.

## A-007 — Enum-like columns are text, validated in the domain layer

**Area:** PRD §8 (database schema)
Status and kind columns (`status`, `kind`, `tier`, `on_shortfall`, ...) are
stored as `text`. Their allowed value sets are defined by the state machines
and Zod schemas in `packages/shared` (T1.5, T2.5) rather than PostgreSQL enums,
so state-machine changes do not require destructive enum migrations.

## A-008 — Ledger append-only privileges target PUBLIC

**Area:** PRD §8, "Ledger tables allow INSERT only for the application role"
The guard migration revokes `UPDATE`/`DELETE` on the ledger tables from
`PUBLIC`. Locally the app connects as the database owner (superuser in the
compose container), which can bypass grants; the deferred zero-sum trigger is
the invariant enforced in every environment. Production must connect as a
non-owner application role for the revokes to be effective.

## A-009 — Integration tests use a migrated `paysplit_test` database

**Area:** AGENTS.md §3 (integration test verification), PRD §14.2
`test:int` creates (if missing) and migrates a dedicated `paysplit_test`
database on the compose Postgres through a Vitest `globalSetup`, instead of
starting Testcontainers per run. `TEST_DATABASE_URL` can point at any Postgres
(e.g. a Testcontainers or CI service instance), so the suite is portable.

## A-010 — UUIDv7 ids are generated client-side

**Area:** PRD §8 ("All primary keys are UUIDv7")
Prisma's `uuid(7)` default generates ids in the client, not the database, so
raw SQL inserts must supply ids explicitly. The format is still UUIDv7.

## A-011 — Columns for tables not detailed in the PRD

**Area:** PRD §8 (`notifications`, `audit_log`, `detection_log`, `admin_users`)
These tables had no column list in the canonical PRD; they were given minimal
columns from PRD v0 §10 plus `created_at` timestamps (and `updated_at` where
rows are mutable). `idempotency_keys` uses a composite `(scope, key)` primary
key because the PRD lists no surrogate id.

## A-012 — KYC identifier storage and name-mismatch rule

**Area:** PRD A3 ("verified legal name stored; name mismatch above threshold
blocks activation; raw BVN/NIN never logged")
Raw BVN and NIN are never persisted, returned or logged: only keyed
HMAC-SHA256 hashes (`bvn_hash`, `nin_hash`) using `FIELD_ENCRYPTION_KEY`. Since
v1 collects no separate profile name, the mismatch check compares the legal
name returned for the BVN against the one returned for the NIN using
token-overlap similarity; below 0.8 the user is set to `kyc_status =
'name_mismatch'` and the request is rejected. A provider rejection sets
`kyc_status = 'failed'`. Plan activation (T2.5) must require `verified`.

## A-013 — Prisma client instances are per workspace package

**Area:** tooling / `apps/api` and `apps/worker`
pnpm creates one `@prisma/client` instance per peer-dependency combination, so
`apps/api` and `apps/worker` may resolve different physical copies. Running
`prisma generate` from `apps/api` only updates the API's copy. The worker
therefore avoids depending on newly generated model types (it reads the kill
switch with raw SQL) until the clients are unified (for example by a shared
database package). After schema changes that the worker must use, run
`prisma generate` from each consuming package.

## A-014 — Admin MFA and kill-switch storage

**Area:** PRD S10, G3 and §8
`admin_users` gained `password_hash` and `mfa_secret_enc` (TOTP secret,
encrypted), and a `system_settings` table stores the global kill-switch flag.
Neither exists in the canonical §8 schema; both are required to implement
admin MFA and an immediate, durable kill switch. Admin JWTs are signed with a
separate `ADMIN_JWT_SECRET` and carry `purpose: admin`.
