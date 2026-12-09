# Security Review Matrix

Maps every PRD security requirement to its implementation and automated test.
Keep this in sync when a control moves.

| ID  | Requirement                                                                                 | Implementation                                                                                         | Verified by                                                                                           |
| :-- | :------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| S1  | Argon2id passwords, min length 10, breached check                                           | `apps/api/src/modules/auth/password.service.ts`, `packages/shared/src/auth.ts`, `breached-password.ts` | `test/auth.int.test.ts` (policy + breached password)                                                  |
| S2  | 15-minute access tokens, rotating refresh, reuse revokes family                             | `token.service.ts`, `jwt-auth.guard.ts`                                                                | `test/auth.int.test.ts` (rotation + reuse + logout)                                                   |
| S3  | OTP/login rate limits, account lockout                                                      | `otp.service.ts`, `auth.service.ts`, `common/rate-limiter.ts`, `rate-limit.guard.ts`                   | `test/auth.int.test.ts` (lockouts, resend limit, IP limit), `rate-limiter.test.ts`                    |
| S4  | Field-level encryption, key rotation                                                        | `packages/shared/src/encryption.ts` (AES-256-GCM keyring), `docs/runbooks/key-rotation.md`             | `encryption.test.ts` (rotation round-trip)                                                            |
| S5  | Webhook raw-byte HMAC, constant-time, dedupe/replay                                         | `packages/providers/src/webhooks.ts`, `webhooks.service.ts`                                            | `webhooks.test.ts`, `test/webhooks.int.test.ts` (forgery, expiry, duplicates)                         |
| S6  | Persisted idempotency keys, references never regenerated                                    | `apps/worker/src/executor.ts`, `retry.ts`                                                              | `apps/worker/test/cycle.int.test.ts` (same reference on retry)                                        |
| S7  | Money-movement guards: unique cycle, exact debit, balance, caps, cancel window, kill switch | `scheduler.ts`, `executor.ts`, `planner.ts`, `kill-switch.service.ts`                                  | worker integration tests (cycle unique, exact debit, balance short, caps, cancel window, kill switch) |
| S8  | Step-up OTP for destination/rule/payday changes                                             | `common/step-up.guard.ts`, `auth.controller.ts`                                                        | `test/auth.int.test.ts` (guards, no cross-use)                                                        |
| S9  | First-payout confirmation for new destinations                                              | **Pending**                                                                                            | -                                                                                                     |
| S10 | Admin role, MFA, audit log                                                                  | `modules/admin/*`, `packages/shared/src/totp.ts`                                                       | `admin.int.test.ts`, `totp.test.ts`                                                                   |
| S11 | No secrets/PII in logs                                                                      | Structured JSON logs, correlation ids, no body logging; `scripts/scan-secrets.mjs`                     | CI secret scan; responses asserted not to echo identifiers                                            |
| S12 | CORS restricted, security headers                                                           | `main.ts`, `security.ts`                                                                               | `auth.int.test.ts` (headers), E2E CORS flows                                                          |
| S13 | Dependency and secret scanning, pinned lockfile                                             | `.github/workflows/ci.yml`, `scripts/scan-secrets.mjs`                                                 | CI; `pnpm audit --prod` clean                                                                         |
| S14 | Own approval controls replace provider OTP                                                  | S7 controls                                                                                            | Same as S7                                                                                            |

## Known gaps before a live pilot

- S9 first-payout confirmation and S11 formal log redaction are still open.
- The ledger `REVOKE` statement is only effective for a non-owner runtime role;
  production must not connect as the table owner (see A-008).
- Rate limiting is in-memory (per process); a Redis-backed limiter is planned.
- Admin console UI and OWASP ZAP baseline scan remain (M4 follow-ups).
