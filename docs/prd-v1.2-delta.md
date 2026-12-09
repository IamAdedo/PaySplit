# PRD v1.2 Delta Analysis

The product owner supplied **PRD v1.2** (PaySplit salary-collection + Wallets model).
It supersedes the earlier direct-debit PRD for product behaviour. This document
records what changes and how the codebase migrates.

> The full v1.2 text was delivered in chat; the owner should commit it as
> `PaySplit-PRD-v1.2.md`. This file is the engineering summary until then.

## Product model changes

| Area                  | Before (v0/v1)                                      | v1.2                                                                                                              |
| :-------------------- | :-------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| Funding               | Direct Debit mandate on the user's own bank account | **Dedicated virtual salary collection account** provisioned per eligible user; salary is paid into it             |
| Destinations          | External bank destinations only                     | **Wallets** (internal, purpose-based, optional target) **and Beneficiaries** (external bank recipients)           |
| Rules                 | Up to 10 rules, any destination                     | Fixed or percentage rules, priority 1–10; **one rule per destination**                                            |
| Percentage base       | Detected income                                     | **Original confirmed salary payment** (does not shrink as rules execute)                                          |
| Shortfall             | `reduce` (partial) or `skip`                        | **Always skip** if the full requested amount is unavailable; record requested and available amounts               |
| Remainder             | Stays in user bank                                  | Stays in the salary collection account                                                                            |
| Execution             | Debit + external payouts                            | Salary confirmed → execute active rules in priority order; manual **Run Now** on unallocated funds                |
| KYC                   | BVN and NIN both                                    | **BVN or NIN** (user chooses) + liveness where required; email verification first; country + phone                |
| Admin                 | Ops console API                                     | Separate admin dashboard: users, salary transactions, destinations, rules, outcomes, **salary pay-in initiation** |
| Wallet money movement | –                                                   | Wallet → salary account where the provider supports it                                                            |
| Records               | CSV ledger export                                   | Transaction history, receipts, CSV **and PDF** statements                                                         |

## What carries over

- Integer-kobo money rules, the double-entry ledger and its DB trigger.
- The deferred zero-sum ledger invariant, append-only ledger and idempotent
  provider references.
- Provider adapter interfaces and the fake provider (extended for salary
  pay-ins and virtual accounts).
- Auth primitives: email verification, Argon2id, refresh rotation, step-up,
  lockouts; the KYC adapter; the webhook receiver.
- The state-machine helper, the worker queue and reconciliation concepts.

## Migration plan (incremental, each step committed)

1. **Domain engine (done in this step):** `allocateSplit()` implements v1.2
   allocation: fixed/percentage of the original salary, priority ordering with
   creation-time tie-breaks, skip-on-insufficient-funds, never over-allocating,
   remainder returned, overall status (successful / partially completed /
   failed).
2. **Schema:** `salary_accounts`, `wallets`, `beneficiaries`, `split_rules`
   (one per destination), `split_executions` + lines, `wallet_movements`,
   `admin_salary_payins`; retire `destinations`/`mandates` after migration.
3. **API:** onboarding (email verification → profile → BVN-or-NIN KYC →
   salary account), wallets, beneficiaries, rules, Run Now, history,
   transactions/receipts/statements, notifications, admin.
4. **Worker:** salary pay-in confirmation → split execution (idempotent),
   beneficiary payouts, wallet movements, reconciliation.
5. **Web:** match the Figma screens (web node 1:8, mobile node 1:9) for the new
   flows: Authentication, KYC, Dashboard, Setup Checklist, Split Rules,
   Transactions, My Wallet, Profile & Settings, Analytics.

## Open questions (from the PRD's section 14)

Salary account provider; exact salary-confirmation provider state; salary
identification among other credits; wallet-to-salary support; equal-priority
tie-break confirmation; KYC provider/liveness integration; limits/fees;
statement formats.

**Decided:** the product is strictly Nigeria-only (no international markets or
non-Nigeria KYC).
