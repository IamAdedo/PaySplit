# Runbook: Deployment

Targets: **staging** and **production-demo** (test-mode money only). Live money
requires the M7 legal/licensing sign-off and is out of scope for this runbook.

## Environments

| Environment       | Purpose                  | Providers                                  |
| :---------------- | :----------------------- | :----------------------------------------- |
| `local`           | development              | fake provider, local Postgres/Redis        |
| `staging`         | integration validation   | fake provider or Paystack test keys        |
| `production-demo` | demo and pilot rehearsal | Paystack test keys, managed Postgres/Redis |

## Prerequisites

- Secrets stored in the platform secret manager (never in the repo).
- Managed PostgreSQL 16 and Redis 7 reachable from the services.
- Container registry access for the API, worker and fake-provider images.

## Required environment variables

| Variable                          | Required        | Notes                             |
| :-------------------------------- | :-------------- | :-------------------------------- |
| `DATABASE_URL`                    | always          | validated at boot                 |
| `REDIS_URL`                       | production      | BullMQ queues                     |
| `JWT_ACCESS_SECRET`               | production      | ≥ 16 chars                        |
| `ADMIN_JWT_SECRET`                | production      | ≥ 16 chars, different from access |
| `FIELD_ENCRYPTION_KEY`            | production      | see the key-rotation runbook      |
| `FIELD_ENCRYPTION_PREVIOUS_KEYS`  | during rotation | comma-separated                   |
| `APP_ORIGIN`                      | production      | exact web origin for CORS         |
| `FAKE_PROVIDER_URL`               | fake mode       | fake provider base URL            |
| `PROVIDER_MODE`                   | always          | `fake` or `real`                  |
| `PAYSTACK_WEBHOOK_SIGNING_SECRET` | real mode       | webhook verification              |
| `MONO_WEBHOOK_SECRET`             | real mode       | Mono header verification          |

The API **refuses to start** when `DATABASE_URL` is missing/invalid or when a
production-only secret is absent (`apps/api/src/config.ts`).

## Build and push

```bash
GIT_SHA=$(git rev-parse --short HEAD)
docker build -f infra/app.Dockerfile --build-arg APP=api -t registry.example/paysplit-api:$GIT_SHA .
docker build -f infra/app.Dockerfile --build-arg APP=worker -t registry.example/paysplit-worker:$GIT_SHA .
docker build -f infra/app.Dockerfile --build-arg APP=fake-provider -t registry.example/paysplit-fake-provider:$GIT_SHA .
docker push registry.example/paysplit-api:$GIT_SHA
docker push registry.example/paysplit-worker:$GIT_SHA
docker push registry.example/paysplit-fake-provider:$GIT_SHA
```

The web app deploys to Vercel from source (`apps/web`), with
`NEXT_PUBLIC_API_URL` pointing at the deployed API.

## Vercel services project

The repo root contains `vercel.json` declaring one Vercel project with three
services and shared routing:

| Service         | Root                 | Public path     | Notes                                                                  |
| :-------------- | :------------------- | :-------------- | :--------------------------------------------------------------------- |
| `web`           | `apps/web`           | `/` (catch-all) | Next.js frontend                                                       |
| `api`           | `apps/api`           | `/api/*`        | NestJS API; `API_PREFIX=api/v1` makes its routes match the public path |
| `fake-provider` | `apps/fake-provider` | none (internal) | reached by the API through the `FAKE_PROVIDER_URL` service binding     |

Configuration notes:

- The `api` service binds `fake-provider`:
  `{ "type": "service", "service": "fake-provider", "format": "url", "env": "FAKE_PROVIDER_URL" }`.
  All API adapters already read `FAKE_PROVIDER_URL`.
- Set `NEXT_PUBLIC_API_URL=/api/v1` for the web service so the browser calls the
  same origin and Vercel routes it to the API.
- Set `API_PREFIX=api/v1` for the API service so its global prefix matches the
  `/api/*` rewrite.
- The **worker cannot run on Vercel**: it is a long-lived BullMQ consumer.
  Run it on Railway/Render (or a scheduled function calling
  `node dist/main.js --once`). Prisma migrations also run outside Vercel
  (`pnpm --filter @paysplit/api db:deploy`) against the managed database.
- `DATABASE_URL` and `REDIS_URL` point at managed instances (e.g. Neon/Supabase
  Postgres and Upstash Redis) configured in the Vercel project environment.
- `vercel dev` runs all three services locally with bindings injected; use it to
  validate routing before deploying.

## Release order

1. **Pre-deploy:** run `pnpm --filter @paysplit/api db:deploy`
   (`prisma migrate deploy`) against the target database.
2. Deploy `api` and verify `GET /v1/health` and `GET /v1/health/ready`.
3. Deploy `worker` (no HTTP port; supervise the process and its logs).
4. Deploy `fake-provider` in staging/demo only.
5. Deploy `web` and verify the login page loads and reaches the API.
6. Smoke check: sign up, verify OTP, run the demo cycle script (T6.2).

## Health and observability

- API liveness: `GET /v1/health`; readiness (DB check): `GET /v1/health/ready`.
- Every response carries `x-request-id`; structured JSON logs include it.
- Alerts: webhook signature failures, payouts pending > 3h, stuck cycles,
  reconciliation mismatches, queue backlog.

## Verify after deploy

- [ ] `docker compose`-equivalent stack healthy in the platform dashboard
- [ ] health + readiness return 200
- [ ] migrations applied (`prisma migrate status`)
- [ ] a demo signup + OTP + onboarding succeeds
- [ ] one simulated cycle completes and the ledger stays balanced
