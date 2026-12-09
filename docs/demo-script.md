# Demo Script

Goal: a person who has never seen the repo can run the full PaySplit demo in
provider test mode (no real money) following this script.

## 0. Prerequisites

- Node.js 20+ (24 recommended), pnpm 12, Docker Desktop
- From the repo root

## 1. Start infrastructure

```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
```

## 2. Install, build, migrate and seed

```bash
pnpm install
pnpm build
pnpm --filter @paysplit/api db:migrate   # apply migrations to paysplit_dev
pnpm --filter @paysplit/api db:seed      # demo user, admin, plan, destinations
```

The seed prints the demo credentials and the current admin TOTP code.

## 3. Start the services (one terminal each)

```bash
# A: fake Paystack / KYC / bank feed / SMS / email  (port 4010)
node apps/fake-provider/dist/server.js

# B: REST API                                      (port 4000)
node apps/api/dist/main.js

# C: background worker (scheduler, executor, retries)
node apps/worker/dist/main.js

# D: web app                                       (port 3000)
pnpm --filter @paysplit/web dev
```

Open <http://localhost:3000> and log in as `demo@paysplit.test` /
`Demo-password-123`.

## 4. Show the plan

1. Go to **Plan**. The seeded plan has four rules: Mother ₦100,000 (priority 1),
   Brother ₦50,000 (2), Destination A 10% (3), Savings ₦200,000 (4).
2. The live preview for a ₦600,000 sample salary shows **total debit
   ₦410,000** and a **₦190,000 remainder** left in the account.
3. Drag a rule to reorder and watch the preview change under a shortfall.

## 5. Fund the account and run a cycle

The executor checks the real-time balance before debiting, so credit the fake
salary account first:

```bash
curl -X POST http://localhost:4010/__admin/bank-feed/credits \
  -H "content-type: application/json" -d "{\"amount_kobo\": 100000000}"
```

1. Go to **Cycles** and click **Run now** (it creates this period's cycle).
2. Either wait for the worker tick or run one deterministic tick:

   ```bash
   node apps/worker/dist/main.js --once
   ```

3. Refresh: the cycle is **completed**. Open it for the receipt: debit
   reference, each payout with its immutable provider reference, ledger-backed
   totals.
4. Click **Export CSV** to download the ledger export (the amounts sum to zero).

## 6. Show failure handling

```bash
# make the next transfer fail
curl -X POST http://localhost:4010/__admin/scenario \
  -H "content-type: application/json" -d "{\"transfer\": \"failed\"}"

# run another cycle (Run now + worker --once), then recover it
curl -X POST http://localhost:4010/__admin/scenario \
  -H "content-type: application/json" -d "{\"transfer\": \"success\"}"
node apps/worker/dist/main.js --once   # retries with the SAME reference
```

For the refund path, backdate the payout's first attempt:

```bash
docker exec -it paysplit-postgres-1 psql -U paysplit -d paysplit_dev \
  -c "UPDATE payouts SET first_attempt_at = now() - interval '25 hours' WHERE status = 'failed_retryable';"
node apps/worker/dist/main.js --once   # refund_due -> refunded
```

## 7. Show the admin controls

Use the TOTP code printed by the seed (regenerate with an authenticator app
using the printed secret if it expired; codes rotate every 30s):

```bash
curl -X POST http://localhost:4000/v1/admin/auth/login \
  -H "content-type: application/json" \
  -d "{\"email\":\"admin@paysplit.test\",\"password\":\"Admin-password-123\",\"totp\":\"<code>\"}"

export ADMIN_TOKEN=<accessToken from the response>

curl http://localhost:4000/v1/admin/cycles -H "authorization: Bearer $ADMIN_TOKEN"

# global kill switch: pauses every non-terminal cycle
curl -X POST http://localhost:4000/v1/admin/kill-switch \
  -H "authorization: Bearer $ADMIN_TOKEN" \
  -H "content-type: application/json" -d "{\"enabled\": true}"

# resume a paused cycle
curl -X POST http://localhost:4000/v1/admin/cycles/<cycleId>/resume \
  -H "authorization: Bearer $ADMIN_TOKEN"

curl -X POST http://localhost:4000/v1/admin/kill-switch \
  -H "authorization: Bearer $ADMIN_TOKEN" \
  -H "content-type: application/json" -d "{\"enabled\": false}"
```

## 8. Cleanup

```bash
# stop local services (Ctrl+C in each terminal)
docker compose -f infra/docker-compose.yml down      # add -v to wipe data
```

## Troubleshooting

- **`pnpm` not found:** enable it (`corepack enable` or the platform installer).
- **Ports busy:** stop the compose app containers
  (`docker compose -f infra/docker-compose.yml stop api worker web fake-provider`).
- **Stale provider types / weird build errors:** `pnpm install` then
  `pnpm --filter @paysplit/api exec prisma generate`.
- **Mandate not debitable:** the seeded mandate is already past its 6-hour
  first-debit delay; a freshly authorized one is not.
