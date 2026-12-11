# PaySplit — Product Requirements Document (v2)

**Version:** 2.0
**Date:** December 2026
**Owner:** @Adedo, I. S.
**Market:** Nigeria (NGN, integer kobo) — **strictly Nigeria; no international
markets in scope**
**Status:** Draft consolidating PRD v1.2 with the delivery/grading brief.

---

## 1. Executive Summary

PaySplit helps salaried users automatically distribute confirmed salary
payments into purpose-based **Wallets** and external **Beneficiaries** using
rules they configure. Each eligible user receives a dedicated **virtual salary
collection account**. When salary is confirmed and available, PaySplit executes
the user's active split rules in priority order and leaves any unallocated
remainder in the salary account. Users can track Wallet balances and optional
savings targets, manage Beneficiaries and split rules, and review transaction
history and receipts.

PaySplit launches in Nigeria with identity verification, liveness, and
financial controls enforced before restricted transactions are permitted.

## 2. Problem Statement

People receive salary into one account and then manually distribute it across
savings, bills, rent, family support and other commitments. The repetition makes
saving inconsistent, causes missed obligations, and leaves little visibility
into what has been allocated or remains available. Users also need trustworthy
answers about whether their instructions executed, what happened when funds were
insufficient, and whether a transfer is pending, failed or complete.

## 3. Product Model

- **Salary collection account.** Each eligible user gets a dedicated virtual
  account. Employers pay salary there. Funds are not splittable until the
  provider and ledger confirm availability.
- **Wallets.** Internal PaySplit destinations with a category, optional target
  amount and balance derived from the ledger.
- **Beneficiaries.** Saved external recipients with bank and payout details.
- **Split rules.** Each rule targets exactly one Wallet or Beneficiary, uses a
  fixed amount or a percentage of the original confirmed salary, and has a
  priority (1 = highest). A destination has at most one rule.
- **Split execution.** One processing run of the active rules against available
  salary funds. Rules execute in priority order; a rule whose full amount is not
  available is skipped (never partially filled) and the reason recorded.
- **Remainder.** Whatever is not allocated stays in the salary account.

## 4. Target Users & Core Use Cases

- Salaried employees splitting pay across savings, bills, rent and family.
- Users with multiple goals (separate Wallets, optional targets).
- Family supporters paying parents, siblings or others automatically.
- Users managing monthly commitments who want a record of each split.

## 5. Scope

### 5.1 In scope (v2)

- Authentication: sign up/sign in (email + password or OTP), sessions, password
  reset. MFA is a bonus.
- KYC: identity verification (BVN **or** NIN for Nigeria) plus liveness via a
  provider sandbox, gating disbursement.
- Income source: link a bank or simulate an incoming salary through a payments
  sandbox (pay-in).
- Wallets and Beneficiaries with payout details.
- Split rules: fixed and/or percentage, ordered by priority, validated against
  income, remainder and rounding handled.
- Automatic execution on the pay cycle and on manual **Run Now**; sandbox
  transfers; savings movement; wallet → salary account movement where supported.
- Double-entry ledger and per-transaction status (pending / success / failed /
  retrying), statements and reconciliation.
- Dashboard (balances, next scheduled split, recent activity, verification
  status), paginated/filterable history with per-transaction detail.
- Notifications: in-app and email for the key events (see §8).
- Settings and management (profile, security, beneficiaries, wallets, rules).
- Receipts and statements (CSV/PDF), audit log, observability, all UI states,
  accessibility, localization/currency, rate limiting, data export, tests and
  OpenAPI docs.
- Admin dashboard (from PRD v1.2): users, salary transactions, destinations,
  rules, execution outcomes, salary pay-in initiation, admin profile.

### 5.2 Out of scope (v2)

- Linking a personal bank account as an alternative salary funding method.
- Automatically splitting other incoming payment types.
- Manual external funding of Wallets.
- Direct external withdrawals from Wallets unless separately approved.
- Weekly/fortnightly or arbitrary schedules; sender-specific conditions.
- Investment, lending, credit, cross-border transfers.
- **International markets** and non-Nigeria identity verification: the product
  is strictly Nigeria-only.
- Live money: sandbox/test mode only until legal and provider sign-off.

## 6. Functional Requirements

### 6.1 Authentication

- Sign up with first name, last name, email, password and confirmation; email
  verification link/code before continuing.
- Sign in with email + password (Argon2id) or OTP.
- Short-lived access tokens and rotating refresh tokens with reuse detection.
- Password reset by emailed code; reset revokes existing sessions.
- Sessions, logout, rate limits and lockouts on auth endpoints.
- MFA (TOTP) is a bonus for users; it is required for admin access.

### 6.2 Onboarding, Profile & KYC

- After email verification the user may enter the dashboard and resume
  onboarding.
- Profile: country and phone number (validated per country). The product is
  Nigeria-only: country is fixed to Nigeria and no international KYC
  jurisdictions are supported.
- Nigeria: choose **BVN or NIN**, submit one identifier, complete liveness where
  required.
- Statuses: not started, in progress, pending review, action required,
  approved, rejected, re-verification required.
- Financial actions stay blocked until mandatory verification is approved;
  enforcement is server-side.

### 6.3 Salary Account & Expected Salary Date

- Provision a dedicated virtual account for eligible users and display name,
  number and bank with copy/share.
- Incoming salary recorded against the right user; duplicate provider events do
  not create duplicate transactions.
- Expected salary date (day 1–31, last day for short months) is informational and
  never triggers a split; automatic execution only follows a confirmed salary.

### 6.4 Wallets & Beneficiaries

- Wallet: name, category (Savings, Emergency, Rent, Bills, Education, Travel,
  Investment, Other), optional target, optional description; balance from the
  ledger; target progress informational only.
- Beneficiary: name, category, bank, account number, looked-up account name for
  confirmation, optional narration; sensitive details masked.
- Save directly or save-and-create-rule; one rule per destination; delete never
  destroys financial history.
- Wallet → salary account movement where the provider supports it, recorded as
  an internal movement.

### 6.5 Split Rules

- Fields: rule name, destination type and destination, allocation method
  (fixed/percentage), value, priority.
- Percentage base is the **original confirmed salary**, never the shrinking
  remainder.
- Priority 1 highest, executed ascending; equal priorities break by creation
  time, then id.
- Validation: one rule per destination, positive values, percent ≤ 100%, total
  configuration validated against income.
- Review and explicit activation; drafts do not execute.

### 6.6 Execution

- A confirmed, available salary triggers the cycle; only active rules run; the
  same salary or cycle can never execute twice.
- Fixed rules run only when fully fundable; otherwise skipped with requested and
  available amounts recorded.
- Percentage rules also pass the available-funds check when their turn arrives.
- Statuses per execution: Successful, Partially Completed, Failed, Pending.
- Run Now evaluates active rules against eligible **unallocated** funds with a
  review step; never splits the same funds twice.
- Provider timeouts reconcile before retry; beneficiary transfers carry
  immutable idempotency references.

### 6.7 Ledger, History & Statements

- Double-entry ledger; every movement represented; entries balance; wallet and
  salary balances derive from the ledger.
- Distinguish salary receipts, wallet allocations, beneficiary transfers,
  wallet-to-salary movements, fees, refunds and reversals.
- Transaction history with filters (type, status, destination, date), search,
  detail view, receipts, CSV and PDF statements reconciling to the ledger.

### 6.8 Dashboard, Settings & Admin

- Dashboard: salary account and balance, salary received for a period,
  allocated, wallet balance, remaining salary, next expected date, recent
  activity, verification prompts, Run Now when eligible.
- Settings: profile, security/notification preferences, salary account, expected
  date.
- Admin: separate dashboard, sign-in + password reset, user list and search,
  verification status, salary pay-in for eligible verified users, destination
  and rule inspection with execution outcomes, run history, profile settings;
  every admin action auditable.

## 7. Provider Integration Architecture (graded)

Every third party is isolated behind a small port; the core (split engine,
ledger, scheduler) never imports a provider SDK.

### 7.1 Verification port

```ts
interface VerificationProvider {
  startKyc(input: KycStartInput): Promise<KycStartResult>; // provider session
  getStatus(reference: string): Promise<KycStatusResult>; // normalized
  handleWebhook(event: RawProviderEvent): Promise<KycStatusResult>;
}
```

### 7.2 Payments port

```ts
interface PaymentProvider {
  payIn(input: PayInInput): Promise<PayInResult>; // salary simulation/pay-in
  transfer(input: TransferInput): Promise<TransferResult>;
  handleWebhook(event: RawProviderEvent): Promise<TransferEvent>;
}
```

### 7.3 Region router

Selects the adapter from the user's country or account type
(`RegionRouter.select({ country, accountType })`). The product is strictly
Nigeria-only, so the router currently resolves to the Nigeria adapters; it keeps
the seam for later expansion without any international flows being built.

### 7.4 Normalized model

One internal verification record and one internal transfer record, with a single
status set:

- Verification: `pending | in_review | approved | rejected`
- Transfer/transaction: `pending | success | failed | retrying`

Provider responses map into these; raw payloads are stored for audit only.

### 7.5 Adapters

Nigeria verification adapter (e.g. Dojah/Smile ID sandbox) and a payment rail
adapter (e.g. Paystack sandbox) plus a dedicated fake provider for automated
tests. **Integrations must be real sandbox integrations, not mocks**; the fake
provider is only for the test suite.

## 8. Notifications

In-app plus email for: verification approved/rejected, split executed (full or
partial), transfer failed or retrying, insufficient funds, upcoming scheduled
split, new-login/security alerts. Transactional email: welcome/verify,
verification result, a receipt per disbursement, failed-transfer alerts, and a
monthly split summary. Email via a sandbox provider (Resend, Brevo, SendGrid,
Mailtrap, Mailgun or Postmark; Gmail SMTP also supported). Push/SMS optional.

## 9. Cross-Cutting Requirements

- **Observability:** structured logging with correlation ids, error tracking
  (e.g. Sentry free tier), health/readiness checks.
- **UI states:** default, empty, loading, error and success on every screen;
  graceful provider/network failure handling.
- **Accessibility:** WCAG 2.2 AA for web and mobile.
- **Localization & currency:** correct NGN formatting from integer kobo,
  timezone-aware scheduling (Africa/Lagos).
- **Rate limiting & abuse protection** on authentication and sensitive endpoints.
- **Data & privacy:** user data export; PII hygiene; no sensitive data in logs.
- **Tests & docs:** meaningful automated tests, README/setup, OpenAPI for the API.
- **Security:** secrets never in the repo or logs, least privilege, masked
  identifiers, auditable sensitive actions, backend enforcement of restrictions.

## 10. Data Model (v2 target)

`users`, `verifications`, `salary_accounts`, `wallets`, `beneficiaries`,
`split_rules` (unique per destination), `split_executions`, `split_execution_lines`,
`transactions`, `ledger_accounts`, `ledger_transactions`, `ledger_entries`,
`wallet_movements`, `provider_events`, `notifications`, `audit_log`,
`admin_users`, `admin_salary_payins`, `system_settings`.

Money is `bigint` kobo; percentages are basis points; ids are UUIDv7; every
financial table is covered by the ledger zero-sum trigger where applicable.

## 11. Non-Functional Requirements

| ID  | Requirement             | Target                                                               |
| :-- | :---------------------- | :------------------------------------------------------------------- |
| N1  | Read API latency        | p95 < 400 ms at 100 concurrent users                                 |
| N2  | Webhook acknowledgement | 200 in < 1 s, processed asynchronously                               |
| N3  | Durability              | worker crash leaves resumable state with no duplicate provider calls |
| N4  | Health                  | liveness + readiness endpoints                                       |
| N5  | Backups                 | daily, 14-day retention, restore tested                              |
| N6  | Accessibility           | WCAG 2.2 AA web and mobile; usable at 360 px                         |
| N7  | Observability           | correlation id per request/job; a cycle traceable end to end         |
| N8  | Money correctness       | zero floating-point money math; ledger invariants in the database    |

## 12. Acceptance & Definition of Done

- Every in-scope flow works end to end against sandbox providers: register →
  verify email → KYC (+liveness) → salary account → wallet/beneficiary →
  rule → salary pay-in → automatic split → history/receipt/statement.
- No duplicate allocation or disbursement under duplicate, delayed or
  out-of-order provider events; uncertain states reconcile before retry.
- Backend enforces all verification and financial restrictions.
- Provider abstraction demonstrated with at least one real sandbox adapter per
  port plus the fake provider for tests.
- WCAG 2.2 AA checks pass on core screens; all UI states exist.
- OpenAPI document generated; README documents setup and architecture.
- Automated tests cover the split engine, ledger, auth, KYC, payments and
  provider webhooks, plus end-to-end browser tests.

## 13. Evaluation Criteria

- **Correctness:** the right thing happens, including hard money logic and edge
  cases (rounding, priority, insufficiency, duplicates, reversals).
- **Craft:** clean structure, readable code, maintainability, consistency.
- **Security & robustness:** auth, PII, secrets, failure and retry handling,
  abuse protection.
- **Integration quality:** real sandboxes wired correctly with reconciliation
  and error handling.

## 14. Dependencies & Open Decisions

Verification provider, liveness provider, virtual-account provider, salary
confirmation state, salary identification, payout provider, wallet-to-salary
support, regulatory/operating model, email/notification services, receipt and
statement generation, admin auth and RBAC.

## 15. Risks

Provider unavailability, delayed/duplicated salary events, ambiguous transfer
states, KYC/liveness failures, restricted actions enforced only in the UI,
ledger mismatch, unauthorized admin access, jurisdiction requirements. Each is
mitigated by the architecture in §7, the ledger and reconciliation, server-side
enforcement, and sandbox-first integration testing.
