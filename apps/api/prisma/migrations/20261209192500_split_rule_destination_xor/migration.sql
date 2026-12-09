-- A split rule targets exactly one destination: a wallet or a beneficiary.
ALTER TABLE "split_rules"
  ADD CONSTRAINT "split_rules_exactly_one_destination"
  CHECK ((("wallet_id" IS NOT NULL)::int + ("beneficiary_id" IS NOT NULL)::int) = 1);
