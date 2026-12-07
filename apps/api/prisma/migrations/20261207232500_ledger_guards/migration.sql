-- One active plan per user (PRD section 8).
CREATE UNIQUE INDEX "plans_user_id_active_key"
  ON "plans" ("user_id")
  WHERE "status" = 'active';

-- The ledger is append-only and every transaction must balance to zero.
-- A deferred constraint trigger allows entries to be inserted one by one
-- inside a transaction and verifies the sum at commit time.
CREATE OR REPLACE FUNCTION "assert_ledger_transaction_balanced"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  checked_transaction_id uuid;
  entry_total bigint;
BEGIN
  checked_transaction_id := COALESCE(NEW."transaction_id", OLD."transaction_id");

  SELECT COALESCE(SUM("amount_kobo"), 0)
    INTO entry_total
    FROM "ledger_entries"
   WHERE "transaction_id" = checked_transaction_id;

  IF entry_total <> 0 THEN
    RAISE EXCEPTION 'unbalanced ledger transaction %: sum(amount_kobo) = %',
      checked_transaction_id, entry_total
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "ledger_entries_balanced"
AFTER INSERT OR UPDATE OR DELETE ON "ledger_entries"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "assert_ledger_transaction_balanced"();

-- Application roles only ever INSERT into the ledger; corrections are
-- reversing transactions. A table owner can bypass this, so the production
-- application role must not own these tables (see docs/assumptions.md).
REVOKE UPDATE, DELETE ON "ledger_entries" FROM PUBLIC;
REVOKE UPDATE, DELETE ON "ledger_transactions" FROM PUBLIC;
