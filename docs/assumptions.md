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
