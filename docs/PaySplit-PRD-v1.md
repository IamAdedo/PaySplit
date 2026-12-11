# PaySplit — Canonical Product Requirements Document (PRD)

**Date:** December 7, 2026  
**Owner:** @Adedo, I. S.  
**Target Market:** Nigeria (NGN / Integer Kobo)  
**Status:** Canonical v1 Specification (Agent-Ready)

---

## 1. Overview

**PaySplit** is a Nigerian fintech web application that, every pay cycle, takes a user's salary and automatically routes each portion to its designated destination—savings accounts and transfers to other people—according to rules the user defines once, while recording every movement in an auditable double-entry ledger.

* **Problem:** Salaried Nigerians split their pay manually every month: transfers to parents and siblings, money set aside for savings, and the rest left for spending. Doing this by hand is repetitive, easy to forget, and leaves no clear audit trail. Money meant for savings often gets spent first.
* **Vision:** Pay yourself and your people first, automatically, with a record you can trust.
* **Worked Example (Reference Scenario):**  
  A user earns **NGN 600,000** (`60,000,000` kobo) per month and defines four rules:
  1. `10%` to Destination A (`NGN 60,000` / `6,000,000` kobo)
  2. `NGN 100,000` (`10,000,000` kobo) to Mother
  3. `NGN 50,000` (`5,000,000` kobo) to Brother
  4. `NGN 200,000` (`20,000,000` kobo) to Savings  
  On payday, PaySplit debits **only the allocated total** (`NGN 410,000` + provider fees) via Direct Debit mandate, disburses funds to the four destinations, and leaves the remaining `NGN 190,000` untouched in the user's own bank account.

### 1.1 Goals (v1)
* **G1.** A user can sign up, verify identity (BVN & NIN), link a salary bank account, and authorize a direct debit mandate end to end.
* **G2.** A user can define up to 10 rules (percentage in basis points or fixed kobo amount) with destinations, priorities, and shortfall policies, and preview exact payouts on a sample salary.
* **G3.** On each pay cycle, the system computes the split deterministically, debits only the allocated total, disburses every payout, and reaches a terminal state with zero duplicate payments.
* **G4.** Every movement is recorded in an immutable double-entry ledger and visible in the user's cycle history with CSV export.
* **G5.** The complete system is deployed and demonstrable in provider test mode, including failure scenarios simulated via `apps/fake-provider`.

### 1.2 Non-Goals (v1)
* Holding customer funds, custodied wallets, or interest-bearing savings inside PaySplit.
* Live-money operation (gated behind legal, licensing, and provider compliance sign-offs in Milestone M7).
* Native mobile apps, multi-currency accounts, international transfers, bill payments, or lending.
* Bank-feed salary detection as a hard v1 dependency (delivered in layers: payday window in v1, pure scoring + fake feed + confirm-first-salary in v1.5, Mono Connect in v2).

### 1.3 Success Metrics (Demo & Pilot Readiness)
* 100% of simulated cycles reach a valid terminal state with ledger entries balanced to zero.
* 0 duplicate payouts under replayed webhooks, retried jobs, or worker crashes in automated tests.
* Onboarding to first active mandate completed in under 5 minutes of active user time (excluding the bank's 6-hour first-debit delay).
* Allocation engine and ledger packages achieve 100% branch coverage with passing property-based tests.

---

## 2. Locked Decisions, Assumptions & Scope

### 2.1 Locked Decisions
| ID | Decision | Value |
| :--- | :--- | :--- |
| **D1** | Launch market & currency | Nigeria, NGN; all monetary amounts stored and computed as integer kobo (`1 NGN = 100 kobo`). |
| **D2** | Collection mechanism | Direct Debit mandate on the user's existing bank account; PaySplit debits only the allocated total plus fees. |
| **D3** | Definition of deployed (v1) | Deployed sandbox/test-mode demo using provider test keys and `fake-provider` failure injection; no real money. |
| **D4** | Tech stack & architecture | TypeScript monorepo (`pnpm`): Next.js (App Router) + NestJS (Fastify) + BullMQ + PostgreSQL + Redis. |
| **D5** | Savings model | Outbound transfer to a user-named savings bank account (internal ledger pot used only in demo simulation). |
| **D6** | Salary detection strategy | Layered behind a single `SalaryDetector` interface: Payday window (v1) $\rightarrow$ Rules + AI scoring + confirm-first-salary (v1.5) $\rightarrow$ Mono Connect bank feed (v2). |
| **D7** | Development methodology | **Mandatory Test-Driven Development (TDD: Red $\rightarrow$ Green $\rightarrow$ Refactor)** enforced per feature, sprint, and epic. |

### 2.2 Assumptions
* **A1.** Paystack is the primary payment provider for Direct Debit mandates, payouts (transfers), and bank account name resolution, encapsulated behind `PaymentProvider` adapter interfaces.
* **A2.** Users hold a salary account at a Nigerian bank supported by Paystack Direct Debit (`available_for_direct_debit=true`).
* **A3.** One primary pay cycle per user per month in v1 (weekly/bi-weekly cadences in v2).
* **A4.** All users are adults with valid BVN and NIN records.
* **A5.** Default operational policies (configurable later):
  * **Failed payouts:** Auto-retry for 24 hours reusing the original provider reference; if still failed, refund the failed payout amount to the user's bank account.
  * **Shortfall handling:** Rules are funded in user-defined priority order (`1..N`); lower-priority rules are either `reduce`d (default) or `skip`ped.
  * **Cancel window:** 30 minutes after payday/detection trigger before debiting (configurable; `0` minutes allowed).

### 2.3 Scope
* **In Scope (v1):** Auth & OTP, BVN/NIN KYC, bank linking & Direct Debit mandates, destination management with name resolution, versioned rule builder & live preview, deterministic allocation engine, cycle scheduler & executor, double-entry ledger, history & CSV export, notifications, admin console & kill switch, fake provider server, CI/CD & deployment.
* **Out of Scope (v1):** Custodied wallets, interest generation, real-money transactions, mobile apps, multi-currency, bill payments, lending, international remittances.

---

## 3. Domain & Provider Research Findings

Research conducted December 7, 2026 against Nigerian payment infrastructure, open banking, and regulatory frameworks:

1. **Paystack Direct Debit Constraints:**
   * Available to Nigerian businesses only and requires explicit enablement by Paystack (request in Week 1).
   * Works only with banks returned by `GET /bank?available_for_direct_debit=true`; onboarding must filter and block unsupported banks.
   * Lifecycle events: `direct_debit.authorization.created` and `direct_debit.authorization.active`. Long-pending authorizations may require a refundable NGN 50 activation charge.
   * **6-Hour First-Debit Delay:** Paystack enforces a 6-hour wait after mandate authorization before the first debit (`first_debit_after = authorized_at + 6h`).
   * Charging an authorization requires passing the exact email used when initializing the authorization.
2. **Paystack Transfers & Test-Mode Caveat:**
   * Bulk transfers require OTP disabled and emit **one webhook per transfer** (`transfer.success`, `transfer.failed`, `transfer.reversed`), not one per batch.
   * **Test Mode Limitation:** Paystack test-mode transfers always return success. Therefore, `apps/fake-provider` is mandatory to test failed, pending, and reversed transfer flows.
   * **Pending NIP Transfers:** Transfers pending longer than 1 hour indicate interbank (NIBSS NIP) delays. Never generate a new reference for a retry—reuse the original persisted reference and reconcile via `GET /transfer/verify/:reference`.
3. **Webhook Verification:**
   * Verify `Paystack-Signature` (timestamped HMAC-SHA512 over `t.rawBody`, 300-second tolerance, constant-time compare) when present, falling back to `X-Paystack-Signature` (HMAC-SHA512 over raw bytes).
   * Mono webhooks authenticate via a plain-text secret header with no body signature; treat Mono webhooks strictly as a "go fetch transactions" signal and never trust webhook body amounts.
4. **Open Banking Landscape (Nigeria):**
   * Okra shut down in May 2025, and Flutterwave announced its acquisition of Mono in January 2026. Mono is the primary surviving provider and must sit behind `BankDataProvider` so it can be swapped if needed.
5. **Compliance & Regulation:**
   * **CBN Licensing:** PSSP licenses do not permit holding customer funds or issuing wallets. PaySplit's direct-debit-to-payout architecture minimizes custody, but formal legal sign-off is required before live-money operation (Milestone M7).
   * **KYC:** Electronic verification of both BVN and NIN against NIBSS/NIMC via Dojah or Smile ID.
   * **NDPA 2023 & GAID 2025:** Explicit user consent for KYC, bank linking, third-party transfers, and LLM narration processing; PII redaction before LLM calls; 72-hour breach notification readiness.

---

## 4. User Personas & Core Journeys

* **Salaried Sola (Primary User):** Earns regular monthly income, supports family members (mother, siblings), wants automated savings before discretionary spending, and demands visibility and control.
* **Family Recipient (Secondary):** Receives transfers on time with clear narrations; does not log into PaySplit.
* **Operator / Admin (Internal):** Monitors cycle health, retries stuck payouts, reconciles ledger discrepancies, and operates the global kill switch.

### Core Journeys
1. **Onboarding:** Register $\rightarrow$ verify email/phone OTP $\rightarrow$ verify BVN & NIN $\rightarrow$ link salary bank account $\rightarrow$ authorize Direct Debit mandate $\rightarrow$ wait for active status + 6h window.
2. **Plan Setup:** Add destinations (resolved & confirmed bank accounts) $\rightarrow$ configure rules (percent or fixed, priority, shortfall mode) $\rightarrow$ set payday & expected salary $\rightarrow$ run live preview $\rightarrow$ activate plan.
3. **Pay Cycle Execution:** Payday/detection triggers cycle $\rightarrow$ user notified $\rightarrow$ cancel window elapses $\rightarrow$ balance checked $\rightarrow$ allocated total debited $\rightarrow$ payouts dispatched $\rightarrow$ receipt sent.
4. **Exception Recovery:** Short salary triggers priority-ordered shortfall reduction/skipping; failed payout auto-retries for 24h before refunding to user's bank account.
5. **Control & Exit:** Edit plan (creates new version for next cycle), pause/skip a cycle, cancel during cancel window, revoke mandate, or export/delete account.

---

## 5. Functional Requirements & Acceptance Criteria

### Epic A: Accounts & Identity
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **A1** | Sign up with email & phone; OTP verification | P0 | OTP expires in 10 min; 5 failed attempts lock for 15 min; resend rate-limited. |
| **A2** | Password login (Argon2id), JWT access (15m) & rotating refresh tokens | P0 | Reusing a revoked refresh token invalidates the entire token family. |
| **A3** | Electronic BVN & NIN verification via `KycProvider` | P0 | Verified legal name stored; name mismatch above threshold blocks activation; raw BVN/NIN never logged. |
| **A4** | Profile & notification preferences | P1 | Independent email and SMS toggles per event type. |
| **A5** | Data export & account deletion | P1 | Export includes full ledger & cycle history; deletion blocked while any cycle is non-terminal. |

### Epic B: Bank Linking & Direct Debit Mandates
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **B1** | Link salary bank account with name resolution | P0 | Supported banks fetched via API; unsupported banks blocked; resolved name confirmed by user. |
| **B2** | Initialize & track Direct Debit mandate | P0 | Local status mirrors provider webhooks (`pending_authorization` $\rightarrow$ `authorized` $\rightarrow$ `active` / `failed` / `revoked`). |
| **B3** | Enforce 6-hour first-debit delay | P0 | Scheduler and manual run reject any debit before `first_debit_after` (`authorized_at + 6 hours`). |
| **B4** | Revoke or replace mandate | P1 | Revoking transitions future non-terminal cycles to `canceled` and notifies user. |

### Epic C: Destinations & Split Rules
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **C1** | Manage destinations (`person` or `savings` bank account) | P0 | Account name resolved & confirmed before saving; max 20 destinations per user; cannot delete if referenced by active rule. |
| **C2** | Define rules (`percent` in bps or `fixed` in kobo, destination, priority, `on_shortfall`) | P0 | Max 10 active rules; priorities unique (`1..N`); invalid values rejected. |
| **C3** | Plan validation | P0 | Total fixed amounts + percentage allocations of expected salary cannot exceed `expected_kobo - keep_minimum_kobo`. |
| **C4** | Live preview on sample salary | P0 | Calls exact `allocate()` production function without mutating state. |
| **C5** | Plan versioning | P0 | Edits create a new `plans.version` effective next cycle; in-flight cycles remain bound to their snapshot version. |
| **C6** | First-payout confirmation for new destinations | P1 | First payout to a newly added destination requires explicit user confirmation. |

### Epic D: Cycles & Execution Engine
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **D1** | Create cycle at payday window start | P0 | Enforced by DB `UNIQUE(user_id, period)`; duplicate triggers are no-ops. |
| **D2** | Deterministic allocation computation | P0 | Stored in `cycle_lines`; percent rules compute against detected/actual income, not setup estimate. |
| **D3** | Cancel window & exact-allocation debit | P0 | Waits `cancel_window_minutes`; checks real-time balance; debits `total_debit_kobo` only. |
| **D4** | Disperse payouts idempotently | P0 | Each payout persists a unique `reference` before provider call; status updated via webhook or TSQ. |
| **D5** | Failure retry & refund policy | P0 | Failed transfers retry with identical `reference` for 24h, then transition to `refund_due` $\rightarrow$ `refunded`. |
| **D6** | Pause, skip, cancel, or run now | P0 | Validated against Section 7 state machine; all transitions audit-logged. |
| **D7** | Daily reconciliation job | P1 | Compares local ledger against provider records; alerts admin on discrepancy. |

### Epic E: Double-Entry Ledger & History
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **E1** | Append-only double-entry ledger in integer kobo | P0 | Every `ledger_transactions` group sums to `0` (enforced by Postgres deferred trigger); no `UPDATE`/`DELETE` permissions. |
| **E2** | Cycle history & receipt view | P0 | Displays debit, per-rule payouts, fees, shortfalls, refunds, timestamps, and provider references. |
| **E3** | CSV export | P1 | Exported CSV totals match ledger entries for selected date range. |
| **E4** | Cycle outcome receipts (Email & SMS) | P1 | Dispatched once per terminal cycle outcome. |

### Epic F: Layered Salary Detection
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **F1** | Layer 1: Payday window + balance check | P0 | Default trigger on user's declared payday; verifies balance $\ge$ `total_debit_kobo` before debiting. |
| **F2** | Fake bank feed for demo & failure tests | P0 | Admin/test endpoint injects salary credits (normal, duplicate, partial, reversed, late) and fires signed webhooks. |
| **F3** | Layer 1.5: Pure scoring engine + confirm-first-salary flow | P1 | Scores credits on type, amount tolerance ($\pm 15\%$), window ($\pm 4$ days), payer fingerprint, and recurrence; new payers prompt confirmation. |
| **F4** | Layer 1.5: LLM narration scorer | P1 | Redacts PII, returns schema-validated JSON, falls back to rules on timeout (>3s) or error; achieves $\ge 0.98$ High-tier precision on 300-item labeled dataset. |
| **F5** | Layer 2: Mono Connect integration | P2 | Behind `BankDataProvider`; webhook triggers transaction fetch & diff; falls back to Layer 1 if consent expires. |

### Epic G: Notifications & Admin Console
| ID | Requirement | Pri | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **G1** | Event notifications | P0 | Covers upcoming cycle, salary detected, cycle complete, payout failed, mandate issue; delivery logged; failures never block cycles. |
| **G2** | Admin console | P0 | RBAC-protected view of users, cycles, payouts, manual retry (reusing reference), and reconciliation; every action audit-logged. |
| **G3** | Global kill switch | P0 | Single-click flag pauses all active cycle progressions (`paused_by_admin`) immediately. |

---

## 6. Domain Model, Allocation Engine & Ledger Specification

### 6.1 Money & Rounding Rules
* All amounts are integer kobo (`bigint` in PostgreSQL). Floats are forbidden across database, API payloads, and business logic.
* Percentages are stored in basis points (`bps`, where `10.00% = 1000` bps, `100.00% = 10000` bps).
* Percentage calculation: `desiredKobo = Math.floor((incomeKobo * bps) / 10000)`. Any fractional kobo remainder stays in the user's account.
* Provider fees (`feeFor(amountKobo)` and `debitFeeKobo`) are paid by the user on top of payouts so recipients receive the exact intended amount.

### 6.2 Pure Allocation Engine (`packages/shared`)
```ts
export type Rule = {
  id: string;
  kind: 'percent' | 'fixed';
  value: number; // bps for 'percent', kobo for 'fixed'
  priority: number; // 1 = highest priority
  destinationId: string;
  onShortfall: 'reduce' | 'skip'; // default: 'reduce'
  createdAt: string;
};

export type AllocationInput = {
  incomeKobo: number;
  rules: Rule[];
  keepMinimumKobo: number; // minimum balance of this income to leave untouched (default 0)
  feeFor: (amountKobo: number) => number;
  debitFeeKobo: number;
  minPayoutKobo?: number; // provider minimum transfer (default 10000 = NGN 100)
};

export type AllocationLine = {
  ruleId: string;
  destinationId: string;
  desiredKobo: number;
  payoutKobo: number;
  feeKobo: number;
  status: 'full' | 'reduced' | 'skipped';
};

export type AllocationOutput = {
  lines: AllocationLine[];
  totalPayoutKobo: number;
  totalFeesKobo: number;
  totalDebitKobo: number;
  remainderKobo: number;
};
```

**Deterministic Algorithm:**
1. `spendable = incomeKobo - keepMinimumKobo - debitFeeKobo`. If `spendable <= 0`, return all lines with `status: 'skipped'`, `payoutKobo: 0`, `feeKobo: 0`.
2. Compute `desiredKobo` for each rule: `Math.floor((incomeKobo * rule.value) / 10000)` for `percent`, or `rule.value` for `fixed`.
3. Sort rules by `priority ASC`, tie-breaking by `createdAt ASC`, then `id ASC`.
4. Iterate through sorted rules tracking `remaining = spendable - spentSoFar`:
   * Let `fullFee = feeFor(desiredKobo)`.
   * If `desiredKobo >= minPayoutKobo` and `desiredKobo + fullFee <= remaining`: fund fully (`payoutKobo = desiredKobo`, `feeKobo = fullFee`, `status = 'full'`).
   * Else if `rule.onShortfall === 'reduce'`: find the largest integer `a` (`minPayoutKobo <= a < desiredKobo`) such that `a + feeFor(a) <= remaining`. If found, fund partially (`payoutKobo = a`, `feeKobo = feeFor(a)`, `status = 'reduced'`); otherwise `status = 'skipped'`.
   * Else (`onShortfall === 'skip'`): mark `status = 'skipped'`, `payoutKobo = 0`, `feeKobo = 0`.
5. Compute `totalDebitKobo = totalPayoutKobo + totalFeesKobo + (totalPayoutKobo > 0 ? debitFeeKobo : 0)` and `remainderKobo = incomeKobo - totalDebitKobo`.

**Mandatory Property-Test Invariants:**
1. `totalDebitKobo <= incomeKobo - keepMinimumKobo` (when `totalPayoutKobo > 0`).
2. For all lines: `0 <= payoutKobo <= desiredKobo`.
3. Pure determinism: identical inputs always produce byte-identical outputs.
4. Priority monotonicity: a lower-priority rule is never funded if a higher-priority `reduce` rule received less than `desiredKobo` (above `minPayoutKobo`).
5. Income monotonicity: increasing `incomeKobo` never decreases any rule's `payoutKobo`.

### 6.3 Double-Entry Ledger Rules (`packages/ledger`)
Ledger accounts:
* `ext:user_bank:<userId>` (external user bank memo account)
* `provider:balance` (clearing balance at payment provider)
* `ext:dest:<destinationId>` (external destination memo account)
* `exp:provider_fees` (provider fee expense account)

| Event | Debit Account | Credit Account | Amount (Kobo) |
| :--- | :--- | :--- | :--- |
| Direct debit succeeds | `provider:balance` | `ext:user_bank:<userId>` | `totalDebitKobo` |
| Payout succeeds | `ext:dest:<destinationId>` | `provider:balance` | `payoutKobo` |
| Provider fee incurred | `exp:provider_fees` | `provider:balance` | `feeKobo` |
| Failed payout refunded | `ext:user_bank:<userId>` | `provider:balance` | `refundedKobo` |

* Every `ledger_transactions` entry has a unique `idempotency_key` and its child `ledger_entries` must sum to `0` (enforced by a PostgreSQL deferred constraint trigger).
* When a cycle reaches a terminal state (`completed` or `completed_with_issues`), its net balance in `provider:balance` must equal `0`.

---

## 7. State Machines

All state transitions execute inside a PostgreSQL transaction that writes an audit/domain event row. Invalid transitions throw a domain error and are rejected.

### 7.1 Mandate State Machine
* `(none)` $\xrightarrow{\text{initMandate}}$ `pending_authorization`
* `pending_authorization` $\xrightarrow{\text{webhook: authorization.created}}$ `authorized` (sets `first_debit_after = now + 6h`)
* `authorized` $\xrightarrow{\text{webhook: authorization.active}}$ `active`
* `pending_authorization | authorized` $\xrightarrow{\text{webhook/timeout: failed}}$ `failed`
* `active` $\xrightarrow{\text{user revoke / provider deactivate}}$ `revoked` (cancels future cycles)
* `active` $\xrightarrow{\text{3 consecutive debit declines}}$ `suspended`

### 7.2 Cycle State Machine
* `(none)` $\xrightarrow{\text{payday window start}}$ `awaiting_income` (guarded by `UNIQUE(user_id, period)`)
* `awaiting_income` $\xrightarrow{\text{income confirmed / payday reached}}$ `planned` (requires active mandate & plan)
* `awaiting_income` $\xrightarrow{\text{window ends without income}}$ `skipped_no_income` *(terminal)*
* `planned` $\xrightarrow{\text{notification sent}}$ `cancel_window` (sets `execute_at = now + cancel_window_minutes`)
* `cancel_window` $\xrightarrow{\text{user cancel / pause}}$ `canceled` *(terminal)*
* `cancel_window` $\xrightarrow{\text{now >= execute\_at & balance sufficient}}$ `debiting`
* `cancel_window` $\xrightarrow{\text{now >= execute\_at & balance insufficient}}$ `awaiting_income` (retries until window ends)
* `debiting` $\xrightarrow{\text{charge.success}}$ `paying`
* `debiting` $\xrightarrow{\text{charge failed (retries exhausted)}}$ `failed` *(terminal)*
* `paying` $\xrightarrow{\text{all payouts success}}$ `completed` *(terminal)*
* `paying` $\xrightarrow{\text{all payouts terminal, >=1 refunded/failed}}$ `completed_with_issues` *(terminal)*
* `any non-terminal` $\xrightarrow{\text{admin kill switch}}$ `paused_by_admin` (resumable)

### 7.3 Payout State Machine
* `(none)` $\xrightarrow{\text{cycle enters paying}}$ `queued` (persists immutable `reference` once)
* `queued` $\xrightarrow{\text{submitted to provider}}$ `submitted` $\xrightarrow{\text{provider ack}}$ `pending`
* `submitted | pending` $\xrightarrow{\text{transfer.success / TSQ success}}$ `success` *(terminal; posts ledger)*
* `submitted | pending` $\xrightarrow{\text{transfer.failed}}$ `failed_retryable` (retries with **same** `reference` up to 24h)
* `pending` $\xrightarrow{\text{> 1h pending}}$ `pending` (polls TSQ every 15m; alerts admin at 3h)
* `failed_retryable` $\xrightarrow{\text{24h window expired}}$ `refund_due` $\xrightarrow{\text{refund transfer success}}$ `refunded` *(terminal; posts ledger)*
* `success` $\xrightarrow{\text{transfer.reversed}}$ `reversed` *(terminal; creates refund task & alerts admin)*

---

## 8. Database Schema (PostgreSQL 16)

All primary keys are UUIDv7; all timestamps are `timestamptz` UTC; all money columns are `bigint` kobo; sensitive columns (`*_enc`) use application-level envelope encryption.

1. **`users`**: `id`, `email (UNIQUE)`, `phone (UNIQUE)`, `password_hash`, `status`, `bvn_hash`, `nin_hash`, `kyc_status`, `legal_name`, `created_at`, `updated_at`
2. **`bank_links`**: `id`, `user_id (FK)`, `bank_code`, `account_number_enc`, `account_name`, `provider_customer_ref`, `status`, `created_at`, `updated_at`
3. **`mandates`**: `id`, `bank_link_id (FK)`, `provider`, `authorization_code_enc`, `auth_email`, `status`, `authorized_at`, `first_debit_after`, `created_at`, `updated_at` (`UNIQUE(provider, authorization_code_enc)`)
4. **`destinations`**: `id`, `user_id (FK)`, `kind ('person'|'savings')`, `label`, `bank_code`, `account_number_enc`, `account_number_hash`, `account_name`, `provider_recipient_code`, `confirmed_at`, `created_at` (`UNIQUE(user_id, bank_code, account_number_hash)`)
5. **`plans`**: `id`, `user_id (FK)`, `version`, `status`, `payday_day`, `window_days`, `expected_kobo`, `keep_minimum_kobo`, `cancel_window_minutes`, `created_at` (`UNIQUE(user_id, version)`; partial unique index on `user_id WHERE status = 'active'`)
6. **`rules`**: `id`, `plan_id (FK)`, `destination_id (FK)`, `kind ('percent'|'fixed')`, `value`, `priority`, `on_shortfall ('reduce'|'skip')`, `created_at` (`UNIQUE(plan_id, priority)`)
7. **`income_sources`**: `id`, `user_id (FK)`, `payer_fingerprint`, `expected_kobo`, `confirmed_at`, `created_at`
8. **`income_events`**: `id`, `user_id (FK)`, `source_tx_id`, `amount_kobo`, `narration`, `posted_at`, `score`, `tier`, `status`, `created_at` (`UNIQUE(user_id, source_tx_id)`)
9. **`cycles`**: `id`, `user_id (FK)`, `plan_id (FK)`, `period (date)`, `income_event_id (FK NULL)`, `status`, `income_kobo`, `total_debit_kobo`, `execute_at`, `completed_at`, `created_at`, `updated_at` (`UNIQUE(user_id, period)`)
10. **`cycle_lines`**: `id`, `cycle_id (FK)`, `rule_id (FK)`, `destination_id (FK)`, `desired_kobo`, `payout_kobo`, `fee_kobo`, `status`
11. **`debits`**: `id`, `cycle_id (FK)`, `amount_kobo`, `reference (UNIQUE)`, `status`, `provider_ref`, `attempts`, `created_at`, `updated_at`
12. **`payouts`**: `id`, `cycle_id (FK)`, `cycle_line_id (FK)`, `destination_id (FK)`, `amount_kobo`, `fee_kobo`, `reference (UNIQUE)`, `status`, `provider_ref`, `first_attempt_at`, `attempts`, `created_at`, `updated_at`
13. **`ledger_accounts`**: `id`, `code (UNIQUE)`, `kind`
14. **`ledger_transactions`**: `id`, `cycle_id (FK NULL)`, `kind`, `idempotency_key (UNIQUE)`, `posted_at`
15. **`ledger_entries`**: `id`, `transaction_id (FK)`, `account_id (FK)`, `amount_kobo (signed bigint)` — *DB deferred trigger verifies `SUM(amount_kobo) = 0` per `transaction_id`; `UPDATE`/`DELETE` revoked for app DB user.*
16. **`provider_events`**: `id`, `provider`, `event_id`, `event_type`, `payload (jsonb)`, `signature_valid`, `received_at`, `processed_at` (`UNIQUE(provider, event_id)`)
17. **`idempotency_keys`**: `key`, `scope`, `request_hash`, `response (jsonb)`, `created_at` (`UNIQUE(scope, key)`)
18. **`notifications`**, **`audit_log`**, **`detection_log`**, **`admin_users`**

---

## 9. System Architecture, Monorepo & API Contract

### 9.1 Monorepo Structure (`pnpm` workspaces)
```text
paysplit/
├── apps/
│   ├── web/              # Next.js (App Router), TypeScript, Tailwind, shadcn/ui, TanStack Query
│   ├── api/              # NestJS (Fastify adapter), REST + OpenAPI, Zod validation, Prisma
│   ├── worker/           # BullMQ processors: scheduler, cycle executor, retries, reconciliation
│   └── fake-provider/    # Simulated Paystack, KYC & bank-feed server with failure injection
├── packages/
│   ├── shared/           # Shared Zod schemas, kobo/bps math, pure allocate() engine, state machines
│   ├── ledger/           # Double-entry posting helpers & invariant checks
│   ├── providers/        # PaymentProvider, KycProvider, BankDataProvider, Sms/Email/Llm adapters
│   └── config/           # Shared ESLint, TypeScript, Prettier configs
├── infra/                # Dockerfiles, docker-compose.yml, deployment configs
├── docs/                 # PRD, ADRs, operational runbooks
└── .github/workflows/    # CI/CD pipelines enforcing TDD gates
```

### 9.2 REST API (`/v1`) & Webhooks
* **Auth & KYC:** `POST /auth/signup`, `POST /auth/verify-otp`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /kyc/verify`, `GET /me`, `PATCH /me`
* **Banking & Mandates:** `GET /banks`, `POST /bank-links`, `POST /mandates`, `GET /mandates/current`, `DELETE /mandates/current`
* **Destinations & Plans:** `POST /destinations`, `POST /destinations/:id/confirm`, `GET /destinations`, `DELETE /destinations/:id`, `GET /plan`, `PUT /plan`, `POST /plan/preview`, `POST /plan/activate`, `POST /plan/pause`
* **Cycles, Detection & Ledger:** `GET /cycles`, `GET /cycles/:id`, `POST /cycles/:id/cancel`, `POST /cycles/run-now`, `POST /cycles/skip`, `POST /income-events/:id/confirm`, `POST /income-events/:id/reject`, `GET /ledger/export.csv`
* **Webhooks & Admin:** `POST /webhooks/paystack`, `POST /webhooks/mono`, `GET /admin/cycles`, `POST /admin/payouts/:id/retry`, `POST /admin/kill-switch`

---

## 10. Implementation Rule: Mandatory TDD per Feature / Sprint / Epic

> **RULE-001 (Strict Red $\rightarrow$ Green $\rightarrow$ Refactor TDD Policy):**  
> No production code for any feature, endpoint, worker processor, state transition, or UI component may be written before failing automated tests defining its exact acceptance criteria, edge cases, and financial invariants exist and fail for the expected reason.

### 10.1 Per-Feature Execution Loop
1. **RED (Write Failing Tests First):** For every task in Section 11, write unit, property, integration, or E2E tests covering:
   * Happy path (e.g., ₦600,000 salary split into 4 destinations with ₦190,000 untouched).
   * Boundary & shortfall cases (`keepMinimumKobo`, partial salary ₦350,000, `minPayoutKobo`, 0% / 100% caps, rounding remainders).
   * Failure & concurrency cases (duplicate webhooks, out-of-order events, worker crash mid-cycle, invalid state transitions, forged HMAC signatures).
2. **GREEN (Minimal Implementation):** Write the cleanest, minimal production code required to pass the failing test suite.
3. **REFACTOR (Harden & Clean):** Refactor duplication, enforce type/lint strictness, and confirm all existing tests remain green.

### 10.2 Sprint & Epic Exit Gates
* **Unit & Property Gate (`Vitest` + `fast-check`):** 100% branch coverage on `packages/shared` (allocation engine, money math, state machines) and `packages/ledger`.
* **Integration Gate (`Supertest` + `Testcontainers`):** 100% pass rate against real PostgreSQL 16 and Redis 7 containers (verifying unique constraints, ledger zero-sum triggers, and BullMQ idempotency).
* **Failure Simulation Gate (`apps/fake-provider`):** Full cycle suite passes duplicate webhook, out-of-order webhook, pending >1h transfer, failed payout $\rightarrow$ 24h retry $\rightarrow$ refund, and worker crash-resume scenarios.
* **E2E Gate (`Playwright`):** End-to-end browser journeys (onboarding, rule builder preview, full ₦600,000 cycle execution, pause/skip/cancel, admin retry) pass before any epic is marked complete.

---

## 11. Milestones & TDD Task Breakdown

| Milestone | Scope | Exit Gate |
| :--- | :--- | :--- |
| **M0: Foundations** | Monorepo (`pnpm`), Docker Compose (`api`, `worker`, `web`, `fake-provider`, `postgres`, `redis`), GitHub Actions CI. | CI runs lint, typecheck, and test runners; `docker compose up` boots all health checks. |
| **M1: Core Domain (TDD)** | `packages/shared` money utils, `allocate()` engine, Prisma schema + ledger trigger, `packages/ledger`, state machines. | 100% branch coverage & property tests pass before any API/UI code starts. |
| **M2: Backend & Workers (TDD)** | Auth/OTP, KYC, bank links, mandates, destinations, plans, webhooks, scheduler, executor, retry/refund reconciler, notifications. | All integration and `fake-provider` failure-simulation tests pass. |
| **M3: Web Application (TDD)** | Next.js App Router shell, onboarding wizard, drag-and-drop rule builder + live preview, dashboard, cycle history & CSV export. | Playwright E2E tests pass for onboarding and full ₦600,000 demo cycle. |
| **M4: Hardening & Admin** | Field-level encryption, rate limits, audit log, RBAC admin console, global kill switch, security/load tests. | Zero open P0 security findings; NFR latency/durability targets verified. |
| **M5: Layered Detection** | Layer 1 payday balance check, `income_events` + rules scorer, fake bank feed + confirm-first-salary UI, LLM scorer + 300-item eval set. | Precision $\ge 0.98$ on High-tier labeled narration set; fallback tests pass. |
| **M6: Deploy & Demo** | Deploy staging & production-demo (Railway/Render + Vercel), seeded ₦600,000 demo accounts, operational runbooks. | Full demo script executes cleanly on live deployed URLs. |
| **M7: Pilot Gate (Separate)** | Legal opinion on CBN licensing, NDPC registration/DPO, Paystack live Direct Debit approval. | Written legal & compliance sign-off before real money. |

### Granular Task Sequence
* **T0.1–T0.3:** Monorepo setup, Docker Compose stack, GitHub Actions CI enforcing TDD gates.
* **T1.1:** Money & basis-points utilities (`packages/shared`) — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T1.2:** Pure `allocate()` engine + property tests + ₦600k / ₦350k worked examples — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T1.3–T1.4:** PostgreSQL schema, zero-sum ledger deferred trigger, and `packages/ledger` posting functions — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T1.5:** Mandate, Cycle, and Payout state machines — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T2.1:** `packages/providers` interfaces + `apps/fake-provider` with signed webhooks & failure injection — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T2.2–T2.5:** Auth/OTP, KYC adapter, BankLink/Mandate lifecycle, Destinations & Versioned Plans API + Preview — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T2.6–T2.9:** Raw-body webhook receivers, BullMQ scheduler & cycle executor, 24h retry/refund/reconciliation worker, notifications — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T3.1–T3.3:** Next.js App Router onboarding, rules builder + live preview, dashboard, history + CSV export + Playwright E2E — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T4.1–T4.3:** Envelope encryption, security hardening, RBAC admin console + kill switch — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T5.1–T5.3:** Salary detection layers (payday trigger, rules detector + fake bank feed, LLM detector + eval gate) — *Red $\rightarrow$ Green $\rightarrow$ Refactor*.
* **T6.1–T6.2:** Production-demo deployment, seeded demo script, runbooks.
