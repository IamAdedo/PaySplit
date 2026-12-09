# Runbook: Rollback

Rolling back **application code is always safe**. Rolling back **database
migrations is not**: migrations are forward-only, so never run a down
migration in staging or production-demo.

## 1. Stop the bleeding first

If money movement is misbehaving, enable the global kill switch before rolling
anything back:

```bash
curl -X POST https://api.example/v1/admin/kill-switch \
  -H "authorization: Bearer $ADMIN_TOKEN" \
  -H "content-type: application/json" \
  -d '{"enabled":true}'
```

This pauses every non-terminal cycle (`paused_by_admin`). Existing provider
references are untouched.

## 2. Roll back the app

1. Find the last good image tag (the registry keeps `$GIT_SHA` tags).
2. Redeploy the previous `api` image, then `worker`, then `web`.
3. Verify `GET /v1/health` and `GET /v1/health/ready` return 200 and that the
   worker is consuming the queue.
4. Disable the kill switch only after the cause is understood; resume paused
   cycles from the admin API (`POST /v1/admin/cycles/:id/resume`).

## 3. If a migration is the problem

Because migrations are forward-only:

1. Keep the kill switch on.
2. Deploy a **forward fix** migration (additive change) and the matching app
   version.
3. If data was corrupted, restore the latest backup into a new database,
   replay the audit of post-backup ledger transactions, then switch
   `DATABASE_URL` (documented last resort; requires an incident review).

## 4. Post-incident

- Record the timeline (request ids, cycle ids, provider references) in the
  incident log.
- Reconcile the ledger (`reconcileDaily`) and verify `provider:balance` nets
  to zero for terminal cycles.
- Add a regression test before shipping the fix.
