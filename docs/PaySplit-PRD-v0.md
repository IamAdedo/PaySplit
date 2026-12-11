# PaySplit PRD

Dec 7, 2026 · @Adedo, I. S.

## 1. Overview

PaySplit is a Nigerian fintech web app that, every pay cycle, takes a user's salary and automatically sends each part to the right place (savings accounts and other people) according to rules the user defines once, and records every movement in an auditable ledger.

**Problem.** Salaried Nigerians split their pay by hand each month: transfers to parents and siblings, money set aside for savings, and the rest for spending. This is repetitive, easy to forget, and leaves no clear record. Money meant for savings often gets spent first.

**Vision.** Pay yourself and your people first, automatically, with a record you can trust.

**Worked example.** A user earns NGN 600,000 per month. Rules: 10% to destination A (NGN 60,000), NGN 100,000 to their mother, NGN 50,000 to their brother, NGN 200,000 to savings. PaySplit debits the allocated NGN 410,000 on payday, pays the four destinations, and leaves NGN 190,000 untouched in the user's own account.

### Goals (v1)

- G1. A user can sign up, verify identity, link a bank account, and authorize a direct debit mandate end to end.
- G2. A user can define up to 10 rules (percentage or fixed amount) with destinations and priorities, and see a live preview on a sample salary.
- G3. On each pay cycle the system computes the split, debits the allocated total, pays every destination, and reaches a terminal state with no double payments.
- G4. Every movement is recorded in a double-entry ledger and visible in the user's history with CSV export.
- G5. The whole product is deployed and demonstrable in provider test mode, including failure scenarios.

### Non-goals (v1)

- Holding customer funds, wallets, or interest-bearing savings inside PaySplit.
- Live-money operation (gated behind legal and licensing sign-off; see Risks).
- Mobile native apps, multi-currency, international transfers, bill payments, lending.
- Automatic salary detection from a bank feed as a hard dependency (delivered as v1.5 and v2 layers; v1 runs on a payday window).

### Success metrics (demo and pilot)

- 100% of simulated cycles reach a terminal state with ledger balanced to zero.
- 0 duplicate payouts under replayed webhooks and retried jobs in the test suite.
- Onboarding to first active mandate in under 5 minutes of user time (excluding the bank's 6-hour first-debit wait).
- Allocation engine: 100% branch coverage and property tests passing.

## 2. Locked decisions, assumptions and scope

### Locked decisions

| ID | Decision | Value |
| --- | --- | --- |
| D1 | Launch market and currency | Nigeria, NGN, amounts stored as integer kobo |
| D2 | How money gets collected | Direct debit mandate on the user's own bank account; PaySplit debits only the allocated total |
| D3 | Definition of deployed | Sandbox/test-mode demo with provider test keys; no real money |
| D4 | Stack | Next.js + Node/TypeScript + PostgreSQL (details in section 9) |
| D5 | Savings | A transfer to a user-named account; an internal ledger pot is used only in the demo |
| D6 | Salary detection | Layered: payday window (v1), rules-based bank-feed detection (v2), AI narration scoring (v1.5, behind the same interface) |

### Assumptions (change these and parts of the spec change)

- A1. Paystack is the primary provider for mandates (Direct Debit), payouts (transfers) and account-name resolution. Provider code sits behind adapter interfaces so it can be swapped.
- A2. Users have a salary account at a bank on the provider's direct-debit list.
- A3. A single pay cycle per user per month in v1 (weekly or bi-weekly later).
- A4. All users are adults with a BVN and NIN.
- A5. Defaults for open product questions (change later if the owner decides otherwise):
  - Failed payouts retry automatically for 24 hours, then the amount is refunded to the user's account.
  - Shortfall rule: rules are funded in user-defined priority order; lower-priority rules are reduced or skipped.
  - Cancel window after detection or payday trigger: 30 minutes (configurable, 0 allowed).

### In scope (v1)

Accounts and KYC, bank linking and mandates, recipients, rules builder, allocation engine, scheduler and executor, double-entry ledger, history and export, notifications, admin console, fake provider server, CI/CD and deployment.

### Out of scope (v1)

Holding balances or wallets, interest, live-money operation, mobile apps, multi-currency, bill payments, lending, international transfers.

## 3. Research findings

Findings below come from web research on 2026-12-07 (search results, not full-page reads). Treat provider behavior as a starting point and re-check against the provider's docs before integrating; see Sources in section 16.

### 3.1 Market and competitors

- Savings apps already automate saving. [PiggyVest](https://www.pulse.ng/story/nigerian-apps-for-automated-savings-2025070415352478397) offers rule-based plans that move money daily, weekly or monthly; Cowrywise's AutoSave can be tied to salary dates; ALAT links transfers to card spending.
- Those products automate saving into their own vaults. In the material reviewed, none advertised splitting one salary across several destinations including payouts to other people (family, dependents) with a per-cycle ledger. That is PaySplit's wedge: a salary-first router, not a savings vault.
- Implication for the product: the user's trust depends on visibility (preview before every cycle, clear receipts, easy pause), because it moves money to third parties.

### 3.2 Provider capabilities that shape the build

| Topic | Finding | Design consequence |
| --- | --- | --- |
| Direct Debit availability | [Paystack Direct Debit](https://paystack.com/docs/v2/payments/recurring/charge-authorization/direct-debit) is for Nigerian businesses only and must be enabled by Paystack | Request enablement in week 1; it is a human dependency |
| Supported banks | Only banks on Paystack's direct-debit list work; the list should be re-checked periodically ([docs](https://paystack.com/docs/payments/direct-debit/)) | Fetch `GET /bank?available_for_direct_debit=true`; block unsupported banks in onboarding |
| Mandate lifecycle | Events `direct_debit.authorization.created` and `.active`; if pending too long, an activation charge of NGN 50 is debited and refunded | Mirror mandate state locally; scheduler must skip non-active mandates |
| First-debit delay | A wait of six hours after authorization before the first charge ([support](https://support.paystack.com/en/articles/2124930)) | UX copy and scheduler guard: `first_debit_after` |
| Charging | Charge a stored authorization code with the same email used to create it; partial debits exist to recover part of an amount ([recurring docs](https://paystack.com/docs/v2/raw/payments/recurring.md)) | Store email with the authorization; model partial debit as a shortfall outcome |
| Bulk payouts | Bulk transfers require OTP disabled; one webhook is sent per transfer, not per batch ([bulk transfers](https://paystack.com/docs/v2/raw/disbursements/transfers/bulk-transfers.md)) | Handle each payout independently; our own approval controls replace OTP |
| Test mode | Test transfers always return success ([docs](https://paystack.com/docs/v2/disbursements/transfers/bulk-transfers)) | Build a fake provider server to simulate failures |
| Pending transfers | Transfers normally finalize within minutes to an hour; pending longer than an hour usually means NIBSS issues, and the original reference must be reused until a final status arrives ([guide](https://support.paystack.com/en/articles/9039298)) | Never create a new reference for a retry; reconcile before any resend |
| Webhook signing | Newer `Paystack-Signature` header carries a timestamp and HMAC-SHA512 over `t.rawBody`, with a 300-second tolerance; `X-Paystack-Signature` (HMAC-SHA512 of the raw body with the secret key) is deprecated but still sent ([webhooks](https://paystack.com/docs/v2/developer-tools/integration/webhooks)) | Verify the new header when present, fall back to the old one; always on raw bytes, constant-time compare |
| Webhook retries | Live: every 3 minutes for 4 tries, then hourly for 72 hours; test mode: hourly for 10 hours ([webhooks](https://paystack.com/docs/payments/webhooks/)) | Handlers must be idempotent; respond 200 fast and process asynchronously |

### 3.3 Bank data (for salary detection)

- Nigeria's open banking framework went live in August 2025; Okra shut down in May 2025 and Mono, now owned by Flutterwave, is the main surviving provider ([ABA report](https://allbusiness.africa/insights/african-open-banking-okra-collapse-2026), [Techpoint](https://techpoint.africa/?p=347455)).
- Mono exposes transactions, real-time balance and income analysis for linked accounts, and sends webhooks when an account connects or its data refreshes ([Mono webhooks guide](https://hookdeck.com/webhooks/platforms/guide-to-mono-webhooks-features-and-best-practices.md)). Its webhook authentication is a plain-text secret header with no body signature, so the webhook is only a trigger to fetch data.
- Implication: detection is refresh-driven (minutes of delay), and vendor concentration is a risk, so the bank-data provider sits behind an adapter.

### 3.4 Regulation and compliance

- **Licensing.** The CBN has several payment-licence categories. Payment-solution licences (PSSP) cannot hold customer funds or issue wallets ([Mondaq](https://www.mondaq.com/navigating-nigerian-fintech-regulations-cbn-sec-and-ndic-licensing-guide/1828710)), and wallet or money-transfer products require a stricter licence ([TechCabal](https://techcabal.com/2025/05/13/cbn-licences-in-nigeria/)). Published CBN targets are about 60 working days for approval in principle ([Brandspur](https://brandspurng.com/?p=203582)). PaySplit's design (debit only allocated amounts, minutes in transit, savings as external transfers) is meant to minimize custody, but legal review is required before any live pilot.
- **KYC.** BVN or NIN is mandatory at Tier 1 and both are required for Tier 2 and 3; verification must be electronic against NIBSS and NIMC rather than self-declared ([Smile ID](https://usesmileid.com/blog/tier-1-transition-navigating-cbn-s-new-customer-verification-requirements), [Dojah](https://dojah.io/blog/identity-verification-payment-providers)). Verify BVN and NIN for every user.
- **Data protection.** The NDPA 2023 and its 2025 implementation directive (GAID) apply; organizations of major importance must register with the NDPC and appoint a data protection officer ([KPMG GAID review](https://assets.kpmg.com/content/dam/kpmg/ng/pdf/2025/05/Review%20of%20the%20NDPA%20General%20Application%20and%20Implementation%20Directive%20GAID%202025.pdf)); breach reporting to the NDPC within 72 hours is expected ([Chambers](https://gpg-pdf.chambers.com/view/203792615/563/)).
- **Transfer rail.** NIP transfers can end in an ambiguous state when the confirmation message fails to complete, which is why status queries and reversals exist ([Brands.ng](https://brands.ng/?p=2380)). Payout logic must treat "pending" as unknown, not failed.

## 4. Users and key journeys

### Personas

- **Salaried Sola (primary).** 25-40, paid monthly into one bank account, supports parents or siblings, wants to save before spending. Cares about trust, clear records and control.
- **Family recipient (secondary).** Receives transfers; never uses the app. Needs the money to arrive on time with a clear narration.
- **Operator/admin (internal).** Monitors cycles, retries failed payouts, reconciles with the provider.

### Key journeys

1. **Onboard.** Sign up, verify phone and email, verify BVN and NIN, link salary account, authorize the mandate, wait for it to become active.
2. **Set up a plan.** Add destinations (a person's bank account or a savings account), define rules (percent or fixed, priority), set payday and expected salary, review the preview, activate.
3. **Run a cycle.** On payday the system computes the plan, notifies the user, waits the cancel window, debits the allocated total, pays each destination, and sends a receipt.
4. **Handle a problem.** A payout fails or salary is short: the user is notified, the system retries or refunds per policy, and the history shows exactly what happened.
5. **Change or stop.** Edit rules (effective next cycle), pause, skip a month, revoke the mandate, delete the account.

## 5. Functional requirements

Each requirement has an ID, a priority (P0 = required for the demo, P1 = should have, P2 = later) and acceptance criteria an agent can test.

### Epic A: Accounts and identity

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| A1 | Sign up with email and phone; OTP verification | P0 | OTP expires in 10 minutes; 5 wrong attempts lock for 15 minutes; resend rate-limited |
| A2 | Login with password (Argon2id), JWT access (15 min) and rotating refresh tokens | P0 | Reused refresh token revokes the whole token family |
| A3 | BVN and NIN verification through the KYC adapter | P0 | Name from BVN/NIN is stored; mismatch with profile name over a threshold blocks activation |
| A4 | Profile and notification preferences | P1 | Email and SMS toggles per event type |
| A5 | Account deletion and data export | P1 | Export includes ledger and history; deletion blocked while a cycle is in flight |

### Epic B: Bank linking and mandates

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| B1 | Link a salary bank account with account-name resolution | P0 | Resolved name must be shown and confirmed; unsupported banks blocked with a clear message |
| B2 | Create and authorize a direct debit mandate | P0 | Local mandate status follows provider webhooks: pending, active, failed, revoked |
| B3 | Respect the first-debit delay | P0 | No debit is scheduled before `first_debit_after` (authorization time + 6 hours) |
| B4 | Revoke or replace a mandate | P1 | Revoking cancels future cycles and notifies the user |

### Epic C: Destinations and rules

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| C1 | Manage destinations: person (bank account) or savings account | P0 | Account name resolved and confirmed before saving; max 20 destinations |
| C2 | Define rules: percentage or fixed kobo amount, destination, priority, optional label | P0 | Max 10 active rules; percentages are whole or 2-decimal numbers; invalid combinations rejected |
| C3 | Rule validation | P0 | Sum of fixed amounts plus percentage of expected salary cannot exceed 100% of expected salary |
| C4 | Live preview on a sample salary | P0 | Preview uses the same allocation engine as production |
| C5 | Plan versioning | P0 | Edits create a new plan version effective from the next cycle; running cycles keep their version |
| C6 | New-destination cooling-off | P1 | First payout to a new destination requires one-tap confirmation by the user |

### Epic D: Cycles and execution

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| D1 | Create a cycle at payday window start | P0 | Exactly one cycle per user per period (unique constraint) |
| D2 | Compute the allocation plan from detected or expected income | P0 | Deterministic; stored with the cycle |
| D3 | Cancel window then debit allocated total only | P0 | Debit equals the sum of planned payouts plus fees; never the full salary |
| D4 | Pay every destination | P0 | Each payout has a unique idempotency reference; webhook confirms final state |
| D5 | Handle failures per policy | P0 | Retry for 24 hours reusing the same reference; then refund the failed amount to the user |
| D6 | Pause, skip a cycle, or run now | P0 | State transitions follow section 7; all are logged |
| D7 | Reconciliation job | P1 | Compares ledger with provider records daily; mismatches create alerts |

### Epic E: Ledger and history

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| E1 | Double-entry ledger in integer kobo | P0 | Every transaction sums to zero; no updates or deletes, only reversing entries |
| E2 | History view per cycle with each movement and status | P0 | Shows debit, each payout, fees, refunds, timestamps and references |
| E3 | CSV export | P1 | Export matches the ledger totals for the selected range |
| E4 | Receipts by email and SMS | P1 | Sent once per cycle outcome |

### Epic F: Salary detection

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| F1 | Payday window trigger with balance check | P0 | Runs only if the real-time balance covers the allocated total |
| F2 | Fake bank feed for demo and tests | P0 | Admin can inject salary credits and fire signed webhooks |
| F3 | Rules-based detection and confirm-first-salary flow | P1 | See section 8 |
| F4 | LLM narration scoring | P1 | See section 8; falls back to rules on failure |
| F5 | Mono Connect integration | P2 | Behind the bank-data adapter |

### Epic G: Notifications and admin

| ID | Requirement | Pri | Acceptance criteria |
| --- | --- | --- | --- |
| G1 | Notify: upcoming cycle, salary detected, cycle complete, payout failed, mandate problem | P0 | Delivery attempts logged; failures never block cycles |
| G2 | Admin console: users, cycles, payouts, retry, mark reconciled | P0 | Role-based access; every action audit-logged |
| G3 | Kill switch | P0 | Admin can pause all cycles globally within one click |

## 6. Domain model, ledger and allocation engine

### 6.1 Core entities

| Entity | Meaning |
| --- | --- |
| User | Verified person who owns a plan |
| BankLink | The user's salary account (bank code, account number, resolved name) |
| Mandate | Direct debit authorization for a BankLink, with provider authorization code |
| Destination | Where money can go: a person's bank account or a savings account |
| Plan | Versioned set of rules, payday settings and policies |
| Rule | One allocation line: percent (basis points) or fixed (kobo), destination, priority, shortfall behavior |
| Cycle | One execution of a plan for one pay period |
| Debit | The single pull from the user's account for a cycle |
| Payout | One transfer to one destination within a cycle |
| LedgerTransaction / LedgerEntry | Balanced double-entry records of every movement |
| IncomeEvent | A detected or declared salary credit |

### 6.2 Money rules

- All amounts are integers in kobo (NGN 1 = 100 kobo). No floats anywhere, including JSON; amounts are serialized as integers or strings.
- Percentages are stored as basis points (10.00% = 1000).
- Percent rules use `floor(income_kobo * bps / 10000)`. Leftover kobo stays with the user.
- Fees are configurable per provider through `feeFor(amountKobo)` and are paid by the user: the total debit is payouts plus payout fees plus debit fee, so recipients receive the exact intended amount.

### 6.3 Allocation engine (pure function)

```ts
type Rule = {
  id: string;
  kind: 'percent' | 'fixed';
  value: number;            // bps for percent, kobo for fixed
  priority: number;         // 1 = funded first
  destinationId: string;
  onShortfall: 'reduce' | 'skip'; // default 'reduce'
};

type Input = {
  incomeKobo: number;
  rules: Rule[];
  keepMinimumKobo: number;   // amount of this income the user wants left untouched, default 0
  feeFor: (amountKobo: number) => number;
  debitFeeKobo: number;
};

type Line = { ruleId: string; destinationId: string; desiredKobo: number; payoutKobo: number; feeKobo: number; status: 'full' | 'reduced' | 'skipped' };
type Output = { lines: Line[]; totalPayoutKobo: number; totalFeesKobo: number; totalDebitKobo: number; remainderKobo: number };

function allocate(input: Input): Output; // deterministic, no I/O
```

**Algorithm**

1. `spendable = incomeKobo - keepMinimumKobo - debitFeeKobo`. If negative, return all lines skipped.
2. Compute `desired` for each rule: percent uses the floor formula; fixed uses `value`.
3. Sort rules by `priority` ascending, tie-break by rule creation time, then rule id.
4. For each rule in order, with `remaining = spendable - spentSoFar`:
   - If `desired + feeFor(desired) <= remaining`, fund it fully (`full`).
   - Else if `onShortfall = 'reduce'`, set `payout` to the largest amount `a` with `a + feeFor(a) <= remaining` and `a >= minPayoutKobo` (provider minimum, default 10000 kobo = NGN 100); status `reduced`. If none, `skipped`.
   - Else `skipped`.
5. `totalDebitKobo = totalPayout + totalFees + debitFeeKobo`; `remainderKobo = incomeKobo - totalDebitKobo`.

**Invariants (must be property-tested)**

- `totalDebitKobo <= incomeKobo - keepMinimumKobo`.
- No line is negative and `payoutKobo <= desiredKobo`.
- Same input always gives the same output.
- A lower-priority rule is never funded while a higher-priority `reduce` rule is below its desired amount.
- Increasing income never decreases any payout (monotonic).

### 6.4 Worked examples

**Example 1: the 600,000 salary** (all amounts in naira for readability; the code uses kobo, and fees are ignored here)

| Rule | Desired | Paid |
| --- | --- | --- |
| 10% to destination A | 60,000 | 60,000 |
| Mother, fixed | 100,000 | 100,000 |
| Brother, fixed | 50,000 | 50,000 |
| Savings, fixed | 200,000 | 200,000 |
| **Total debited** |  | **410,000** |
| Left in the user's account |  | 190,000 |

**Example 2: salary is only 350,000** with priority order mother 1, brother 2, destination A 3, savings 4

| Rule | Desired | Paid | Status |
| --- | --- | --- | --- |
| Mother | 100,000 | 100,000 | full |
| Brother | 50,000 | 50,000 | full |
| 10% to destination A | 35,000 | 35,000 | full |
| Savings | 200,000 | 165,000 | reduced |

The user is notified that savings was reduced by 35,000 and sees it in history.

### 6.5 Double-entry ledger

Accounts: `ext:user_bank:<userId>` (external memo account), `provider:balance` (PaySplit's balance at the provider), `ext:dest:<destinationId>` (external memo account), `exp:provider_fees`.

| Event | Debit | Credit | Amount |
| --- | --- | --- | --- |
| Debit succeeds | `provider:balance` | `ext:user_bank` | total debit |
| Payout succeeds | `ext:dest` | `provider:balance` | payout amount |
| Payout fee charged | `exp:provider_fees` | `provider:balance` | fee |
| Failed payout refunded to user | `ext:user_bank` | `provider:balance` | refunded amount |

Rules: entries are append-only (corrections are new reversing transactions); each transaction's entries sum to zero; each transaction has a unique `idempotency_key`; when a cycle reaches a terminal state, that cycle's net balance in `provider:balance` is zero.

## 7. State machines

All transitions run inside a database transaction that also writes an `events` row. An invalid transition is rejected and logged, never silently applied.

### 7.1 Mandate

| From | Trigger | To | Notes |
| --- | --- | --- | --- |
| (none) | User starts authorization | `pending_authorization` | Provider reference stored |
| `pending_authorization` | Webhook `direct_debit.authorization.created` | `authorized` | `first_debit_after = now + 6h` |
| `authorized` | Webhook `direct_debit.authorization.active` | `active` | Eligible for debits once `first_debit_after` has passed |
| `pending_authorization` | Pending too long | `pending_authorization` | Offer the activation charge (NGN 50, refunded by provider) |
| any non-terminal | Provider failure or timeout | `failed` | User asked to retry |
| `active` | User revokes or provider deactivates | `revoked` | All future cycles move to `canceled` |
| `active` | Debit declined repeatedly (3 cycles) | `suspended` | User notified; needs re-authorization |

### 7.2 Cycle

| From | Trigger | Guard | To |
| --- | --- | --- | --- |
| (none) | Scheduler at payday window start | No cycle exists for (user, period) | `awaiting_income` |
| `awaiting_income` | Income event confirmed or payday reached | Mandate `active`; plan active | `planned` (allocation computed and stored) |
| `awaiting_income` | Window ends with no income |  | `skipped_no_income` (user notified, can run manually) |
| `planned` | Notification sent |  | `cancel_window` (ends at `execute_at`) |
| `cancel_window` | User cancels or pauses |  | `canceled` |
| `cancel_window` | `execute_at` reached | Real-time balance covers total debit | `debiting` |
| `cancel_window` | `execute_at` reached | Balance short | `awaiting_income` (retry until window ends) |
| `debiting` | Charge success webhook |  | `paying` (create payouts) |
| `debiting` | Charge failure | Retries left | `debiting` (new attempt, same cycle) |
| `debiting` | Charge failure | No retries left | `failed` |
| `paying` | All payouts terminal, all `success` |  | `completed` |
| `paying` | All payouts terminal, some refunded or failed |  | `completed_with_issues` |
| any | Admin kill switch |  | `paused_by_admin` (resumable) |

Terminal states: `completed`, `completed_with_issues`, `skipped_no_income`, `canceled`, `failed`.

### 7.3 Payout

| From | Trigger | To | Notes |
| --- | --- | --- | --- |
| (none) | Cycle enters `paying` | `queued` | Unique reference generated once and stored; never regenerated |
| `queued` | Submitted to provider | `submitted` |  |
| `submitted` | Provider acknowledges | `pending` | Treated as unknown, not failed |
| `pending` or `submitted` | Webhook `transfer.success` or status check shows success | `success` | Ledger posting |
| `pending` or `submitted` | Webhook `transfer.failed` | `failed_retryable` | Retry with the same reference until 24 hours after first attempt |
| `pending` | No final status after 1 hour | `pending` | Status check every 15 minutes; alert admin after 3 hours |
| `failed_retryable` | Retry window ends | `refund_due` |  |
| `refund_due` | Refund to user's account completed | `refunded` | Ledger posting |
| `success` | Webhook `transfer.reversed` | `reversed` | Create a refund task and alert admin |

A payout is never re-submitted with a new reference until the provider has returned a final failure status for the old one.

## 8. Salary detection specification

Detection is layered so the product works without it. Detection decides when to start a cycle; it never overrides the safety guards in section 7.

### 8.1 Layers

| Layer | Version | Source of truth | Behavior |
| --- | --- | --- | --- |
| 1. Payday window | v1 | User-declared payday and expected amount | At window start, check balance and run |
| 2. Bank feed | v2 | Mono (behind `BankDataProvider`) | Webhook says data refreshed; fetch transactions; diff; score credits |
| 3. AI scoring | v1.5 (same interface) | LLM reads narration | Returns structured score for each candidate credit |

### 8.2 Interface

```ts
interface SalaryDetector {
  score(tx: CandidateTx, ctx: UserIncomeContext): Promise<DetectionResult>;
}

type CandidateTx = { id: string; amountKobo: number; type: 'credit'; narration: string; postedAt: string };
type UserIncomeContext = { expectedKobo: number; paydayDay: number; windowDays: number; knownPayerFingerprints: string[] };
type DetectionResult = { isSalary: boolean; confidence: number; payer?: string; period?: string; reasons: string[] };
```

Implementations: `RulesDetector`, `LlmDetector`, `CompositeDetector` (weighted policy with rules as the floor). If the LLM call fails or times out (3 seconds), the composite returns the rules result.

### 8.3 Rules signals (each contributes to the score)

- Credit above a minimum amount.
- Amount within a tolerance of expected (default plus or minus 15%).
- Posted within the payday window (default plus or minus 4 days).
- Normalized payer fingerprint matches a confirmed payer (lowercase, strip digits and reference tokens, collapse spaces).
- Recurrence: same fingerprint seen in the previous month.

### 8.4 Confidence tiers and actions

| Tier | Condition | Action |
| --- | --- | --- |
| High | Score at least 0.9 and payer fingerprint already confirmed by the user | Create `IncomeEvent(confirmed)` and start the cycle (cancel window applies) |
| Medium | Plausible but new payer, or amount outside tolerance | Push "Is this your salary?"; cycle starts only after the user confirms |
| Low | Anything else | Store as `ignored` for evaluation |

New users are always in the Medium tier until their first salary is confirmed. Confirming saves the payer fingerprint.

### 8.5 LLM scoring requirements

- Model output is JSON validated against a schema; invalid output counts as a failure and falls back to rules.
- Prompt input is limited to narration, amount, date, and the expected amount; account numbers, individuals' names and identity numbers are redacted before the call.
- Results are cached by normalized narration; every call logs input hash, model version and output for audit.
- The LLM can only raise or lower a score; the High tier still requires a confirmed payer fingerprint.

### 8.5.1 Evaluation (release gate)

- Labeled set of at least 300 synthetic and anonymized narrations: salary, family transfers, refunds, loan disbursements, betting wins, POS reversals, bonuses, partial salaries.
- Metric priority: precision first (a false positive moves money), recall second. Gate: precision at least 0.98 on the High tier on the labeled set.
- Re-run on every prompt or model change.

### 8.6 Edge cases

- Duplicate refresh or webhook: unique constraint on (user, source transaction id) prevents a second cycle.
- Two credits in one window: the first starts the cycle; the second becomes a prompt, "Run a split on this too?".
- Credit reversed after payout: cycle flagged for review; no automatic clawback.
- Salary arrives late: `awaiting_income` retries until the window ends, then `skipped_no_income` with a manual "I've been paid, run now" action.
- Bank link expired or consent lapsed: fall back to Layer 1 and prompt re-linking.

### 8.7 Demo support

The fake bank feed (section 12.6) injects credits, fires webhooks, and can simulate duplicates, partial amounts, reversals and late salary.

## 9. Architecture, stack and repo layout

### 9.1 Components

| Component | Responsibility | Tech |
| --- | --- | --- |
| `apps/web` | User app and admin console UI | Next.js (App Router), TypeScript, Tailwind, shadcn/ui, React Hook Form + Zod, TanStack Query |
| `apps/api` | REST API, auth, business logic, webhook receivers | Node.js, TypeScript, NestJS (Fastify adapter), Prisma, OpenAPI |
| `apps/worker` | Job processors: scheduler, executor, reconciliation, notifications | Node.js, BullMQ |
| `apps/fake-provider` | Simulated Paystack, KYC and bank-feed servers with signed webhooks and failure injection | Node.js, Fastify |
| `packages/shared` | Zod schemas, types, money utilities, allocation engine | TypeScript |
| `packages/ledger` | Ledger posting functions and invariants | TypeScript |
| `packages/providers` | Adapter interfaces and implementations | TypeScript |
| PostgreSQL | System of record, including ledger | Postgres 16 |
| Redis | Queues, rate limits, short caches | Redis 7 |

### 9.2 Data and request flow

1. The browser calls `apps/api` over HTTPS with a short-lived JWT.
2. The API validates with shared Zod schemas, reads or writes Postgres, and enqueues jobs in Redis.
3. `apps/worker` runs the scheduler (cron-like repeatable jobs), builds cycles, calls provider adapters and writes ledger entries in the same transaction as state changes.
4. Providers call `apps/api` webhooks. The receiver verifies the signature on the raw body, stores the event (unique on provider event id), returns 200, and enqueues processing.
5. The worker processes webhook events idempotently and advances state machines.
6. Notifications go out through the notification adapter; failure never blocks a cycle.

### 9.3 Architecture principles

- Business rules live in `packages/shared` and `packages/ledger` as pure functions; controllers stay thin.
- Every provider call goes through an adapter interface with a real implementation and a fake one chosen by environment variable.
- State changes and ledger postings happen in one database transaction.
- Every external call carries an idempotency key persisted before the call is made.
- No secrets in code or logs; amounts are always integer kobo.

### 9.4 Repo layout

```text
paysplit/
  apps/
    web/            # Next.js
    api/            # NestJS
    worker/         # BullMQ processors
    fake-provider/  # test doubles
  packages/
    shared/         # schemas, money, allocation engine
    ledger/
    providers/      # paystack, kyc, sms, email, bank-data, llm adapters
    config/         # eslint, tsconfig, prettier
  infra/            # Dockerfiles, compose, deploy config
  docs/             # PRD, ADRs, runbooks
  .github/workflows # CI/CD
```

### 9.5 Stack summary

| Layer | Choice |
| --- | --- |
| Language | TypeScript everywhere |
| Package manager | pnpm workspaces |
| Frontend | Next.js, Tailwind, shadcn/ui, React Hook Form, Zod, TanStack Query |
| Backend | NestJS on Fastify, Prisma, OpenAPI generated from Zod |
| Database | PostgreSQL |
| Queue | BullMQ on Redis |
| Auth | Argon2id, JWT access plus rotating refresh tokens |
| Integrations | Paystack, KYC provider (Dojah or Smile ID), Termii (SMS), Resend or Postmark (email), Mono (v2), Claude API (detection) |
| Testing | Vitest, Supertest, Playwright, fake-provider |
| CI/CD | GitHub Actions, Docker |
| Hosting | Railway or Render for api, worker, Postgres, Redis; Vercel or same host for web |
| Observability | Sentry, structured JSON logs, Better Stack or Grafana |

## 10. Data model

PostgreSQL. All ids are UUIDv7. All timestamps are `timestamptz` in UTC. All money columns are `bigint` kobo. Every table has `created_at`; mutable tables have `updated_at`.

| Table | Key columns | Constraints and indexes |
| --- | --- | --- |
| `users` | id, email, phone, password\_hash, status, bvn\_hash, nin\_hash, kyc\_status, legal\_name | unique(email), unique(phone); BVN and NIN stored encrypted plus a keyed hash for lookup |
| `bank_links` | id, user\_id, bank\_code, account\_number\_enc, account\_name, provider\_customer\_ref | one active salary link per user |
| `mandates` | id, bank\_link\_id, provider, authorization\_code\_enc, auth\_email, status, authorized\_at, first\_debit\_after | index on (status); unique(provider, authorization\_code) |
| `destinations` | id, user\_id, kind (person or savings), label, bank\_code, account\_number\_enc, account\_name, provider\_recipient\_code, confirmed\_at | unique(user\_id, bank\_code, account\_number\_hash); max 20 per user (enforced in code) |
| `plans` | id, user\_id, version, status, payday\_day, window\_days, expected\_kobo, keep\_minimum\_kobo, cancel\_window\_minutes | unique(user\_id, version); one `active` plan per user (partial unique index) |
| `rules` | id, plan\_id, destination\_id, kind, value, priority, on\_shortfall | unique(plan\_id, priority) |
| `income_sources` | id, user\_id, payer\_fingerprint, expected\_kobo, confirmed\_at |  |
| `income_events` | id, user\_id, source\_tx\_id, amount\_kobo, narration, posted\_at, score, tier, status | unique(user\_id, source\_tx\_id) |
| `cycles` | id, user\_id, plan\_id, period (date), income\_event\_id, status, income\_kobo, total\_debit\_kobo, execute\_at, completed\_at | **unique(user\_id, period)**; unique(income\_event\_id) where not null |
| `cycle_lines` | id, cycle\_id, rule\_id, destination\_id, desired\_kobo, payout\_kobo, fee\_kobo, status |  |
| `debits` | id, cycle\_id, amount\_kobo, reference, status, provider\_ref, attempts | unique(reference) |
| `payouts` | id, cycle\_id, cycle\_line\_id, destination\_id, amount\_kobo, fee\_kobo, reference, status, provider\_ref, first\_attempt\_at, attempts | unique(reference) |
| `ledger_accounts` | id, code, kind | unique(code) |
| `ledger_transactions` | id, cycle\_id, kind, idempotency\_key, posted\_at | unique(idempotency\_key) |
| `ledger_entries` | id, transaction\_id, account\_id, amount\_kobo (signed) | check: entries per transaction sum to 0 (enforced by deferred constraint trigger); no UPDATE or DELETE grants |
| `provider_events` | id, provider, event\_id, event\_type, payload, signature\_valid, received\_at, processed\_at | unique(provider, event\_id) |
| `idempotency_keys` | key, scope, request\_hash, response, created\_at | unique(scope, key) |
| `notifications` | id, user\_id, channel, template, status, attempts |  |
| `audit_log` | id, actor\_type, actor\_id, action, entity, entity\_id, before, after, ip, created\_at | append-only |
| `detection_log` | id, user\_id, income\_event\_id, detector, model\_version, input\_hash, output, created\_at |  |
| `admin_users` | id, email, role |  |

### Required database-level guarantees

- Unique `(user_id, period)` on `cycles` so a user can never have two cycles for one period.
- Unique `reference` on `debits` and `payouts` so a provider call can never be duplicated.
- Ledger entries per transaction sum to zero, enforced in the database, not only in code.
- Ledger tables allow INSERT only for the application role.
- Provider events are deduplicated on `(provider, event_id)`.
- Sensitive columns (`*_enc`) use application-level envelope encryption with a key from the secrets manager.

## 11. API specification

REST over HTTPS, JSON, base path `/v1`. An OpenAPI document is generated from the Zod schemas and committed. Auth is `Authorization: Bearer <jwt>`. Mutating endpoints accept an `Idempotency-Key` header. Errors use `{ "error": { "code", "message", "details" } }`. Pagination is cursor-based (`?cursor=&limit=`).

### 11.1 Endpoints

| Method and path | Purpose | Notes |
| --- | --- | --- |
| `POST /auth/signup` | Create account | Sends OTP |
| `POST /auth/verify-otp` | Verify phone or email | Rate-limited |
| `POST /auth/login` | Login | Returns access and refresh tokens |
| `POST /auth/refresh` | Rotate refresh token | Reuse detection |
| `POST /auth/logout` | Revoke refresh token |  |
| `POST /kyc/verify` | Submit BVN and NIN | Async; webhook or polling result |
| `GET /me` / `PATCH /me` | Profile and preferences |  |
| `GET /banks` | Supported banks for direct debit | Cached for 6 hours |
| `POST /bank-links` | Link salary account (resolves name) |  |
| `POST /mandates` | Start mandate authorization | Returns provider authorization step |
| `GET /mandates/current` | Mandate status |  |
| `DELETE /mandates/current` | Revoke | Cancels future cycles |
| `POST /destinations` | Add destination (resolves name) | Returns resolved name for confirmation |
| `POST /destinations/:id/confirm` | Confirm resolved name |  |
| `GET /destinations` / `DELETE /destinations/:id` | List or remove | Cannot delete if referenced by an active rule |
| `GET /plan` | Current plan and rules |  |
| `PUT /plan` | Replace plan (creates new version) | Validates rules per C3 |
| `POST /plan/preview` | Run allocation on a sample salary | Uses the production engine |
| `POST /plan/activate` / `POST /plan/pause` | Lifecycle |  |
| `GET /cycles` / `GET /cycles/:id` | History with lines, debit, payouts |  |
| `POST /cycles/:id/cancel` | Cancel during cancel window |  |
| `POST /cycles/run-now` | Manual trigger when salary is known | Same guards apply |
| `POST /cycles/skip` | Skip the next cycle |  |
| `POST /income-events/:id/confirm` / `reject` | Answer "Is this your salary?" |  |
| `GET /ledger/export.csv` | CSV export | Date-range filter |
| `POST /webhooks/paystack` | Provider webhook | Raw body verification |
| `POST /webhooks/mono` | Bank-data webhook | Secret header, constant-time compare; trigger only |
| `GET /admin/cycles`, `POST /admin/payouts/:id/retry`, `POST /admin/kill-switch` | Admin operations | Admin role; audit-logged |

### 11.2 Webhook receiver rules

1. Read the raw body as bytes before any JSON parsing.
2. Verify the signature: prefer the timestamped `Paystack-Signature` (HMAC-SHA512 over `t` + `.` + raw body, 300-second tolerance, constant-time compare); fall back to the deprecated `X-Paystack-Signature` (HMAC-SHA512 of raw body with the secret key) when the new header is absent. Optionally also allow-list provider IPs.
3. Insert into `provider_events` with a unique `(provider, event_id)`; a duplicate returns 200 without reprocessing.
4. Return 200 immediately; process in the worker.
5. For payment and transfer events, re-verify state with the provider API before moving money-related state forward.

### 11.3 Example: plan preview

```json
POST /v1/plan/preview
{ "incomeKobo": 60000000 }

200 OK
{
  "lines": [
    { "ruleId": "r1", "label": "Destination A (10%)", "desiredKobo": 6000000, "payoutKobo": 6000000, "feeKobo": 5350, "status": "full" },
    { "ruleId": "r2", "label": "Mother", "desiredKobo": 10000000, "payoutKobo": 10000000, "feeKobo": 5350, "status": "full" }
  ],
  "totalPayoutKobo": 41000000,
  "totalFeesKobo": 21400,
  "totalDebitKobo": 41021400,
  "remainderKobo": 18978600
}
```

Only two of the four lines are shown, and fee figures are illustrative; real values come from the configured `feeFor` function.

## 12. Integrations

Every integration is an interface in `packages/providers` with a real and a fake implementation, selected by `PROVIDER_MODE=real|fake`. Agents build against the interface and the fake first.

### 12.1 Payment provider interface

```ts
interface PaymentProvider {
  listDirectDebitBanks(): Promise<Bank[]>;
  resolveAccount(bankCode: string, accountNumber: string): Promise<{ accountName: string }>;
  initMandate(input: { userEmail: string; bankCode: string; accountNumber: string; address: Address }): Promise<{ reference: string; authorizationStep: AuthStep }>;
  verifyMandate(reference: string): Promise<MandateState>;
  deactivateMandate(authorizationCode: string): Promise<void>;
  chargeMandate(input: { authorizationCode: string; email: string; amountKobo: number; reference: string }): Promise<ChargeResult>;
  createRecipient(input: { bankCode: string; accountNumber: string; name: string }): Promise<{ recipientCode: string }>;
  transfer(input: { recipientCode: string; amountKobo: number; reference: string; reason: string }): Promise<TransferResult>;
  verifyTransfer(reference: string): Promise<TransferState>;
  verifyCharge(reference: string): Promise<ChargeState>;
}
```

### 12.2 Paystack mapping

| Interface method | Paystack capability | Notes |
| --- | --- | --- |
| `listDirectDebitBanks` | `GET /bank?available_for_direct_debit=true` | Cache; refresh periodically |
| `resolveAccount` | Account resolution | Show resolved name to the user |
| `initMandate` | `POST /customer/authorization/initialize` with `channel: direct_debit` | Pass account and address; mandate events arrive by webhook |
| `verifyMandate` | `GET /customer/authorization/verify/:reference` |  |
| `chargeMandate` | `POST /transaction/charge_authorization` | Use the same email as when the authorization was created; confirm via `charge.success` or verify |
| `createRecipient`, `transfer` | Transfer recipients and transfers (NUBAN, NGN) | One webhook per transfer: `transfer.success`, `transfer.failed`, `transfer.reversed` |
| `verifyTransfer` | `GET /transfer/verify/:reference` | Used by the pending-payout reconciler |

Bulk transfers may be used for batching, but each transfer is tracked independently because webhooks are per transfer and OTP must be disabled for bulk. Single transfers are acceptable for v1 volumes. Respect rate limits (back off on HTTP 429).

### 12.3 KYC provider

`KycProvider.verifyBvn`, `verifyNin`, `matchName`. Real implementation: Dojah or Smile ID (choose one in M2). Store only the verification result, matched name, and hashes; never log raw BVN or NIN.

### 12.4 Notifications

`SmsProvider` (Termii) and `EmailProvider` (Resend or Postmark). Templates versioned in the repo. Delivery results are stored; failures retry with backoff and never block money movement.

### 12.5 Bank-data provider (v2)

`BankDataProvider.link`, `listTransactions(since)`, `getBalance`, `unlink`. Real implementation: Mono Connect (consent-based). The webhook handler only enqueues a fetch; it never trusts amounts in the webhook body.

### 12.6 Fake provider server (`apps/fake-provider`)

A standalone server that mimics the provider endpoints and sends correctly signed webhooks. Required capabilities:

- Mandate flow: created, active, failed; configurable delay.
- Charge outcomes: success, insufficient funds, declined, timeout.
- Transfer outcomes: success, failed, pending for N minutes, reversed, duplicate webhook, out-of-order webhook.
- Bank feed: inject a salary credit, duplicate credit, partial salary, reversed credit, late salary.
- Admin API and a small UI to trigger scenarios; scenarios are reusable in end-to-end tests.

Because Paystack's test mode always returns success for transfers, failure paths are tested only through this fake.

## 13. Security, privacy and compliance

### 13.1 Security requirements

| ID | Requirement |
| --- | --- |
| S1 | Passwords hashed with Argon2id; minimum length 10; breached-password check |
| S2 | Access tokens 15 minutes; refresh tokens rotated on use; reuse revokes the family |
| S3 | OTP and login rate limits per account and per IP; account lockout with notification |
| S4 | Field-level envelope encryption for account numbers, authorization codes, BVN and NIN; keys in the host secrets manager; key rotation procedure documented |
| S5 | Webhooks verified on raw bytes with constant-time comparison; duplicate and replayed events ignored |
| S6 | All provider calls use persisted idempotency keys; references are never regenerated for retries |
| S7 | Money-movement guards in plain code: one cycle per (user, period), debit equals allocated total only, balance check, per-cycle cap and per-recipient cap, cancel window, global kill switch |
| S8 | Step-up verification (OTP) to add a destination, change a rule, or change payday |
| S9 | New destination requires explicit first-payout confirmation (C6) |
| S10 | Admin actions require admin role, MFA, and are written to the audit log |
| S11 | Secrets never in the repo or logs; structured logs redact account numbers, BVN, NIN, tokens |
| S12 | CORS restricted to the web origin; CSRF protection for cookie flows; security headers (CSP, HSTS) |
| S13 | Dependency scanning and secret scanning in CI; pinned lockfile |
| S14 | Since bulk transfers require OTP to be disabled at the provider, the app's own approval controls (S7 to S9) are the compensating controls |

### 13.2 Privacy (Nigeria Data Protection Act 2023)

- Lawful basis and explicit consent captured for: KYC processing, bank linking, mandate authorization, third-party transfers, and AI processing of transaction narrations.
- Data minimization: store only what is needed; redact before sending anything to the LLM.
- Data subject rights: export (A5), correction, deletion subject to financial-record retention.
- Retention policy: ledger and audit records retained for the period set by legal counsel; personal profile data deleted or anonymized on account closure where permitted.
- Breach response runbook with notification to the NDPC within 72 hours of awareness.
- Registration with the NDPC as a data controller or processor of major importance if thresholds apply; appoint a data protection officer. Both are launch-gate items, not v1 demo blockers.

### 13.3 Financial-regulation gates (before any real-money pilot)

- Written legal opinion on whether the debit-then-payout flow constitutes holding customer funds and which CBN licence, or licensed-partner arrangement, applies.
- Provider approvals: Paystack live account with Direct Debit enabled, KYC provider contract.
- AML/CFT controls: transaction monitoring rules for unusual destinations or amounts, suspicious-activity escalation procedure.
- Terms of service, privacy policy and a clear authorization screen explaining that PaySplit will debit the user's account and pay named third parties.

### 13.4 Abuse and fraud considerations

- A mule risk exists: attackers could use PaySplit to move funds from compromised accounts. Mitigations: the mandate is created from the user's own verified account, destinations need step-up and first-payout confirmation, and per-recipient and per-cycle caps apply.
- Rule changes take effect from the next cycle, with a notification, which limits damage from a hijacked session.

## 14. Non-functional requirements, testing and operations

### 14.1 Non-functional requirements

| ID | Requirement | Target |
| --- | --- | --- |
| N1 | API latency, read endpoints | p95 under 400 ms at 100 concurrent users |
| N2 | Webhook acknowledgement | 200 returned in under 1 second; processing is asynchronous |
| N3 | Cycle durability | A worker crash at any point leaves the cycle resumable with no duplicate provider calls |
| N4 | Availability (demo) | 99% during demo windows; health and readiness endpoints |
| N5 | Data durability | Daily Postgres backups, 14-day retention, restore tested once before launch |
| N6 | Accessibility and responsiveness | Web app usable at 360 px width; WCAG 2.1 AA for core flows |
| N7 | Observability | Every request and job has a correlation id; every cycle is traceable end to end in logs |
| N8 | Money correctness | Zero floating-point arithmetic on money; ledger invariants enforced in the database |

### 14.2 Testing strategy

| Level | Scope | Tooling | Must-have cases |
| --- | --- | --- | --- |
| Unit | Allocation engine, money utils, detector rules, state transitions | Vitest | Property tests for all invariants in 6.3; rounding; shortfall ordering; invalid transitions rejected |
| Integration | API with real Postgres and Redis | Supertest, Testcontainers | Auth flows, plan validation, unique constraints, ledger sum-to-zero trigger |
| Contract | Provider adapters against the fake provider | Vitest | Each adapter method against each fake scenario |
| Failure simulation | Full cycles through the worker with the fake provider | Vitest + fake-provider | Duplicate webhook, out-of-order webhook, worker crash mid-cycle, pending transfer for over an hour, payout failure then refund, debit declined, reversed transfer, balance short |
| End to end | Browser flows | Playwright | Onboarding to active mandate; rules builder preview; full 600,000 demo cycle; pause and skip; admin retry |
| Security | Webhook forgery, replay, IDOR, rate limits | Vitest, ZAP baseline | Tampered body rejected; another user's ids return 404 |
| Detection evaluation | Labeled narration set | Script | Precision gate in 8.5.1 |

Coverage gates in CI: allocation engine and ledger packages at 100% branch coverage; overall at least 80% lines.

### 14.3 Environments and deployment

- Environments: `local` (docker compose with fake provider), `staging` (fake or Paystack test keys), `production-demo` (Paystack test keys, no real money).
- CI (GitHub Actions) on every pull request: install, lint, typecheck, unit and integration tests, build, dependency and secret scan. Merge to `main` deploys to staging; manual promotion to production-demo.
- Database migrations are forward-only and run in the deploy pipeline before the new version starts.
- Configuration through environment variables validated at boot with Zod; the app refuses to start when required values are missing.
- Feature flags for: AI detection, bank-feed detection, auto-start without confirmation.

### 14.4 Operations

- Alerts: webhook signature failures spiking, payouts pending over 3 hours, cycle stuck in a non-terminal state past its expected time, ledger invariant violation, reconciliation mismatch, queue backlog.
- Runbooks in `docs/runbooks`: stuck payout, duplicate payout suspicion, provider outage, kill switch, key rotation, data-breach response.
- Admin console shows each cycle's timeline of state changes, provider references, and a retry action that reuses the original reference.

## 15. Milestones and agent task breakdown

### 15.1 Working agreement for AI agents

- Read this PRD first; section numbers and requirement IDs (A1, C3, D5, S7, N3) are the reference vocabulary. Cite IDs in commits and pull requests.
- Build in the order of the tasks below. Do not start a task until its dependencies are merged.
- Money is integer kobo. Never use floating-point for amounts. Never construct a new provider reference for a retry.
- Business logic goes in `packages/shared` and `packages/ledger` as pure functions with tests; controllers stay thin.
- Any provider call goes through an adapter and has a fake implementation first.
- Do not add dependencies beyond section 9 without writing a short ADR in `docs/adr`.
- Every task ends with: tests written and passing, lint and typecheck clean, docs updated, and a one-paragraph summary of what changed and anything left undone.
- When this PRD is ambiguous or contradicts itself, stop and ask, or record the assumption in `docs/assumptions.md`; never invent provider behavior.
- Never commit secrets. Use `.env.example` for variable names only.

### 15.2 Milestones

| Milestone | Outcome | Gate to move on |
| --- | --- | --- |
| M0 Foundations | Monorepo, CI, local compose, empty apps boot | CI green; `docker compose up` runs everything |
| M1 Core domain | Money utils, allocation engine, ledger, state machines as pure code | Engine at 100% branch coverage; invariants property-tested |
| M2 Backend | Auth, KYC adapter, bank links, mandates, destinations, plans, API, webhooks, scheduler, executor, reconciliation | Failure-simulation suite passes against the fake provider |
| M3 Web app | Onboarding, rules builder with preview, dashboard, history, controls | Playwright onboarding and full-cycle flows pass |
| M4 Hardening | Security controls, audit log, admin console, load and security tests | No open P0 security issues; N-requirements met |
| M5 Detection | Rules detector, fake bank feed, confirm-first-salary flow, LLM scorer, evaluation set | Precision gate in 8.5.1 passes |
| M6 Deploy and demo | Staging and production-demo deployed, seeded accounts, runbooks | Demo script runs end to end on deployed environment |
| M7 Pilot gate (separate) | Legal, licensing, provider live approvals | Written sign-offs per 13.3 |

### 15.3 Task list

| ID | Task | Depends on | Done when |
| --- | --- | --- | --- |
| T0.1 | Create pnpm monorepo with apps and packages per 9.4; shared tsconfig, ESLint, Prettier, Husky | none | `pnpm build`, `lint`, `test` run in CI |
| T0.2 | Docker compose for api, worker, web, fake-provider, Postgres, Redis | T0.1 | One command starts the stack; health endpoints return OK |
| T0.3 | GitHub Actions pipeline per 14.3 | T0.1 | PR checks run; failing tests block merge |
| T1.1 | `packages/shared` money utilities (kobo, bps, formatting, safe arithmetic) | T0.1 | Unit tests incl. rounding |
| T1.2 | Allocation engine per 6.3 with property tests | T1.1 | Invariants pass; worked examples 1 and 2 reproduced exactly |
| T1.3 | Prisma schema and migrations per section 10, including DB constraints and ledger trigger | T0.2 | Migration applies; constraint tests pass |
| T1.4 | `packages/ledger` posting functions per 6.5 | T1.3 | Unbalanced transaction rejected at DB level |
| T1.5 | State machine modules for mandate, cycle, payout per section 7 | T1.3 | Invalid transitions rejected; transitions write events |
| T2.1 | Provider adapter interfaces and fake provider server per 12.1 and 12.6 | T0.1 | Fake supports all listed scenarios with signed webhooks |
| T2.2 | Auth module (A1, A2, S1 to S3) | T1.3 | Auth tests incl. refresh reuse detection |
| T2.3 | KYC adapter and flow (A3) | T2.1, T2.2 | BVN and NIN verification against fake; no raw identifiers in logs |
| T2.4 | Bank links and mandate flow (B1 to B4) | T2.1, T1.5 | Mandate state follows webhooks; first-debit delay enforced |
| T2.5 | Destinations and plans APIs with validation and preview (C1 to C5) | T1.2, T2.2 | Preview equals production engine output |
| T2.6 | Webhook receivers per 11.2 | T2.1, T1.3 | Forged, duplicate and out-of-order events handled |
| T2.7 | Scheduler and cycle executor per section 7 (D1 to D6) | T1.4, T1.5, T2.4, T2.5, T2.6 | Full cycle completes on fake provider; crash-resume test passes |
| T2.8 | Payout failure, retry, refund and pending reconciliation (D5, D7) | T2.7 | All failure scenarios in 14.2 pass |
| T2.9 | Notifications adapters and templates (G1) | T2.2 | Delivery logged; failure does not block cycles |
| T3.1 | Web app shell, auth screens, onboarding wizard | T2.2, T2.3, T2.4 | Playwright onboarding passes |
| T3.2 | Destinations and rules builder with live preview | T2.5 | Matches API preview; validation errors shown |
| T3.3 | Dashboard, cycle history, export, pause, skip, cancel (E2, E3, D6) | T2.7 | Playwright full-cycle flow passes |
| T4.1 | Security controls S4 to S13; audit log | T2.7 | Security test suite passes |
| T4.2 | Admin console and kill switch (G2, G3) | T2.7 | Role checks tested; actions audit-logged |
| T4.3 | Load and security scans; fix findings | T4.1, T4.2 | N1 to N8 verified |
| T5.1 | Payday-window trigger with balance check (F1) | T2.7 | Runs only when balance covers total |
| T5.2 | Fake bank feed and rules detector, confirm flow (F2, F3) | T2.1, T2.7 | Edge cases in 8.6 tested |
| T5.3 | LLM detector, redaction, cache, fallback, evaluation set (F4) | T5.2 | Precision gate passes; fallback tested |
| T6.1 | Deploy staging and production-demo with secrets and migrations | T4.3 | Health checks green; rollback documented |
| T6.2 | Seed data, demo script, runbooks | T6.1 | A new person can run the demo from the script |
| T7.1 | Pilot gate checklist per 13.3 | T6.2 | Owner sign-off recorded |

Tasks without a dependency between them can run in parallel (for example T2.1, T1.1 and T0.3 after T0.1).

## 16. Risks, open questions and appendix

### 16.1 Risks

| ID | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| R1 | The debit-then-payout flow is judged to be holding customer funds, requiring a stricter licence | Medium | High | Minimal-custody design; legal opinion and licensed-partner route before any live pilot (13.3) |
| R2 | Double payout from retries, replays or crashes | Low with controls | High | Persisted references, unique constraints, idempotent handlers, crash-resume tests |
| R3 | Partial failure: debit succeeds, some payouts fail | High over time | Medium | Retry with same reference, refund policy, pending reconciliation, clear user messaging |
| R4 | Ambiguous transfer state (pending for hours) | Medium | Medium | Treat pending as unknown; status checks; never resend with a new reference |
| R5 | Direct debit friction: limited banks, authorization delay, Paystack enablement lead time | High | Medium | Request enablement in week 1; bank-support check in onboarding; clear delay messaging |
| R6 | Provider concentration (Paystack, Mono under Flutterwave) | Medium | Medium | Adapter interfaces; contracts tested against fakes |
| R7 | LLM false positive on salary detection | Low | High | Confirmed-payer requirement for auto-start; precision gate; deterministic guards; cancel window |
| R8 | Use as a mule channel from a hijacked account | Low | High | Step-up auth, first-payout confirmation, caps, rule changes effective next cycle |
| R9 | NDPA non-compliance (consent, retention, breach reporting) | Medium | High | Section 13.2 controls; DPO and registration as launch gate |
| R10 | Test-mode behavior hides production failures (transfers always succeed in test) | High | Medium | Fake provider failure suite; provider docs re-checked before pilot |

### 16.2 Open questions for the owner

1. Confirm the defaults in A5: refund-after-24-hours policy, shortfall priority ordering, 30-minute cancel window.
2. Who pays provider fees: the user (current spec) or PaySplit? Pricing and business model are not yet defined.
3. Should a minimum balance be left in the user's account by default (`keepMinimumKobo`), and should the UI warn above 80% allocation?
4. Is PaySplit the final product name and brand?
5. KYC provider choice (Dojah or Smile ID) and SMS provider confirmation, to be fixed at M2.
6. Which bank-data provider terms are acceptable for v2, given Mono's ownership by Flutterwave?

### 16.3 Glossary

- **Cycle:** one execution of a plan for one pay period.
- **Mandate:** the user's authorization for PaySplit to debit their bank account.
- **Allocated total:** sum of payouts plus fees that a cycle will debit.
- **Kobo:** 1/100 of a naira; the storage unit for all money.
- **NIP:** NIBSS Instant Payment, Nigeria's interbank transfer rail.
- **BVN / NIN:** Bank Verification Number / National Identification Number.
- **NDPA / NDPC / GAID:** Nigeria Data Protection Act 2023 / Commission / General Application and Implementation Directive 2025.

### 16.4 Environment variables (names only)

`DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FIELD_ENCRYPTION_KEY`, `PROVIDER_MODE`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SIGNING_SECRET`, `KYC_PROVIDER`, `KYC_API_KEY`, `TERMII_API_KEY`, `EMAIL_API_KEY`, `MONO_SECRET_KEY`, `MONO_WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `SENTRY_DSN`, `APP_ORIGIN`, `FEATURE_AI_DETECTION`, `FEATURE_BANK_FEED_DETECTION`, `FEATURE_AUTO_START`.

### 16.5 Sources

Research date: 2026-12-07. These come from search results, not full-page reads; re-check provider behavior in the official docs before integrating.

- Paystack: [Direct Debit](https://paystack.com/docs/v2/payments/recurring/charge-authorization/direct-debit), [Direct Debit (overview)](https://paystack.com/docs/payments/direct-debit/), [Direct Debit support article](https://support.paystack.com/en/articles/2124930), [Recurring payments](https://paystack.com/docs/v2/raw/payments/recurring.md), [Bulk transfers](https://paystack.com/docs/v2/raw/disbursements/transfers/bulk-transfers.md), [Webhooks](https://paystack.com/docs/v2/developer-tools/integration/webhooks), [Webhook events](https://paystack.com/docs/payments/webhooks/), [Pending transfers guide](https://support.paystack.com/en/articles/9039298)
- Bank data: [Mono webhooks guide (Hookdeck)](https://hookdeck.com/webhooks/platforms/guide-to-mono-webhooks-features-and-best-practices.md), [Open banking and the Okra collapse](https://allbusiness.africa/insights/african-open-banking-okra-collapse-2026), [Flutterwave and Mono (Techpoint)](https://techpoint.africa/?p=347455)
- Regulation: [CBN licences (TechCabal)](https://techcabal.com/2025/05/13/cbn-licences-in-nigeria/), [Licensing guide (Mondaq)](https://www.mondaq.com/navigating-nigerian-fintech-regulations-cbn-sec-and-ndic-licensing-guide/1828710), [CBN licence timelines (Brandspur)](https://brandspurng.com/?p=203582), [BVN and NIN requirements (Smile ID)](https://usesmileid.com/blog/tier-1-transition-navigating-cbn-s-new-customer-verification-requirements), [KYC for payment providers (Dojah)](https://dojah.io/blog/identity-verification-payment-providers), [NDPA GAID review (KPMG)](https://assets.kpmg.com/content/dam/kpmg/ng/pdf/2025/05/Review%20of%20the%20NDPA%20General%20Application%20and%20Implementation%20Directive%20GAID%202025.pdf), [Fintech regulation 2025 (Chambers)](https://gpg-pdf.chambers.com/view/203792615/563/), [NIP failures (Brands.ng)](https://brands.ng/?p=2380)
- Market: [Nigerian automated savings apps (Pulse)](https://www.pulse.ng/story/nigerian-apps-for-automated-savings-2025070415352478397)
