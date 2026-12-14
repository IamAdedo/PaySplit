-- Money-safety hardening: resumable split executions, transfer retry state,
-- idempotent funding sources and admin login lockout / TOTP replay protection.

ALTER TABLE "admin_users"
  ADD COLUMN "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "locked_until" TIMESTAMPTZ(6),
  ADD COLUMN "last_totp_step" INTEGER;

ALTER TABLE "split_executions" ADD COLUMN "source_key" TEXT;
CREATE UNIQUE INDEX "split_executions_source_key_key" ON "split_executions"("source_key");

ALTER TABLE "split_execution_lines"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "last_attempt_at" TIMESTAMPTZ(6),
  ADD COLUMN "failure_reason" TEXT;

CREATE INDEX "wallet_movements_wallet_id_direction_status_idx"
  ON "wallet_movements"("wallet_id", "direction", "status");
