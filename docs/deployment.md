# Deployment and recovery

## Release gate

Check `vercel daemons inspect simulator` and confirm a ready instance on the production deployment. With no viewers, run `node tests/clock.mjs` against the configured public demo. The probe opens no sockets. A successful health response alone cannot verify a running worker. If the worker is stopped, inspect instance logs, resource limits and environment bindings. Restore an authorized always-on worker before scoring the release. Never reset match tables or force deliveries to pass the clock check.

Compare the deployed public push key with the one paired to the worker's private key. Sensitive production variables can be absent from CLI exports, leaving local defaults in effect. Keep private keys out of logs. Verify a new subscription and a natural wicket with the tab closed. Check [the current audit](verification.md) for known gaps.

## Hosted release

[Public match](https://krikbuzz-live-eight.vercel.app) · [Vercel project](https://vercel.com/ritik-rajs-projects-379ff15d/krikbuzz-live) · [Live checks and quota limits](production.md)

1. Link the project with the Vercel CLI. Confirm the project and team before deploying. Use Node 22, Vite and Fluid compute. Keep production database access confined to production. Use a separate database for previews or skip preview deployment. A build runs migrations.
2. Connect Neon Free in Singapore through the Marketplace. The deployment uses the pooled `DATABASE_URL` with verified TLS. The operator checks use `POSTGRES_URL` from that same integration. Never expose either value to Vite client code.
3. Add `JWT_SECRET` (at least 32 random bytes), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to Production. Generate the key pair privately with `npm run vapid`. Use an HTTPS contact URL or monitored mailto URI. Keep signing keys stable across releases. No API token is needed for the embedded model.
4. Run `npm ci`, the checks in the README, `npm run build` and `npm run cloud:bundle`. Push application changes to the linked main branch. Avoid duplicating this deployment with a second CLI release. The ignore command compares with VERCEL_GIT_PREVIOUS_SHA to skip documentation-only changes when available. [vercel.json](../vercel.json) builds Vite, bundles the Node entry and applies tracked SQL under an advisory lock. [api/live.mjs](../api/live.mjs) accepts API requests and WebSocket upgrades. The [daemon image](../Dockerfile.simulator) launches the simulator, private inference and push worker automatically. Confirm both **Match clock online** and **Inference online** in daemon logs.
5. Run the [production checks](production.md). Keep the deployment URL and earlier release ID for recovery. For an optional permanent admin, run the seed as described in step 5 of the Node instructions using the intended production connection in a clean private shell. Never leave admin credentials in the app environment. The live write probe creates synthetic accounts, records predictions and demotes the operator. It retains test records. Use the read-only probes for routine checks.
6. For rollback, promote a previously verified compatible production deployment from the project dashboard. Confirm both function and daemon revisions, verify score continuity using `tests/public-storage.ts`, check AI and reconnect, and retain the same keys. See the database recovery notes below before any schema rollback.

The [cloud entry](../server/cloud.ts) tails the PostgreSQL outbox per active function instance. The [daemon](../server/daemon.ts) expires the transient outbox window after 90 seconds. Stored deliveries remain available for replay. Use a separate database for the Redis deployment below because its consumer deletes published outbox entries. The fallback model is pinned in the image.

## AI providers

Set GEMINI_API_KEY and GROQ_API_KEY as hidden server secrets in Vercel Production, then redeploy both the function and daemon. Never prefix keys with VITE_. The [adapter](../server/providers.ts) contacts Gemini 3.1 Flash-Lite first, then Groq GPT-OSS 20B on timeout, quota exhaustion or invalid output. Local Qwen handles remaining requests on the hosted deployment. The standalone Node setup uses the optional OpenAI-compatible adapter as its last step. Explicit block or uncertain verdicts are final. Chat fails closed when no verdict is available.

| Daily attempt budget | Commentary | Summary | Ask | Moderation |
| --- | ---: | ---: | ---: | ---: |
| Gemini | 100 | 40 | 100 | 60 |
| Groq | 12 | 8 | 45 | 25 |

These are application defaults. Override each lane with MAX_<PROVIDER>_<LANE>, for example MAX_GROQ_ASK. Zero disables that lane for that provider. PostgreSQL counts attempts by database date. Check actual rate limits and billing in each provider console. Each generated line uses only the current delivery. The worker switches to a local template after 4.8 seconds or on validation failure. Generated lines, Ask answers and moderation decisions are never reused across requests.

Use a dedicated TEST_DATABASE_URL and run npm run test:provider -- gemini or npm run test:provider -- groq for live probes. The failover argument simulates Gemini HTTP 429 and calls Groq. These checks use provider quota. Production logs contain routing events with lane, provider and failure category. Never print keys or request bodies. Rotate a key by replacing its production secret, redeploying, verifying the new secret works, and revoking the old key.

## Self-hosted Node or Compose

Use Node 22.13+ or the included two-stage Dockerfile, persistent PostgreSQL 17 and an always-on web process. Set a restart policy and probe `/api/health`. Suspending the host interrupts scoring. Allow up to 20 database connections per process.

1. Run `npm ci && npm run build` or `docker build -t krikbuzz:RELEASE .`. Inject runtime secrets via the host's secret manager. Keep test database credentials out of production.
2. Set `DATABASE_URL` with verified TLS for remote Postgres. Set the same random `JWT_SECRET` of at least 32 bytes and `SEED` on all replicas. For multiple replicas, configure a private authenticated `REDIS_URL` and a unique `REDIS_CHANNEL` per deployment. Synchronize host clocks.
3. Set `LLM_API_KEY`, `LLM_MODEL` and `LLM_BASE_URL` for OpenAI-compatible chat completions with strict JSON schema. Include `/v1` in the base URL. Budget for both active feeds, approximately 37,000 demo balls/day plus tournament balls and retries. Size MAX_COMMENTARY against total volume. The default 42,000 attempts may be insufficient for two feeds. Allow separate capacity for summaries, Ask and mandatory moderation. No environment flag can bypass moderation. Allow enough tokens per minute. Configure positive daily attempt limits with `MAX_COMMENTARY`, `MAX_SUMMARY`, `MAX_ASK` and `MAX_MODERATION`. Set a provider spending cap. Check pending jobs before enabling a key because the worker will process the backlog.
4. Generate one pair privately using `npm run vapid`. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` (a monitored mailto URI). Keep the pair stable across deploys. In a supported HTTPS browser sign in and enable alerts under Connection. Background the tab, wait for a new wicket, check one alert, reopen and replay, then unsubscribe and confirm silence. Alerts are browser-specific. Disable them before leaving a shared device. The subscription snapshot and atomic dequeue give at most one send attempt per wicket. A transient push failure after dequeue can lose an alert. TTL is 30 seconds.
5. Back up Postgres and run `npm run migrate` once as a release step. The migration initializes demo without resetting it. For an admin run `npm run seed` once with temporary `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12 or more characters, up to 72 bytes). This sets the password and promotes the named account. Use a private operator email before exposing signup. Remove both values afterwards.
6. Use `npm start` with the platform's `PORT`. The worker runs inline by default. For dedicated workers set `WORKER=external` on all web processes and start `npm run worker` with the same database, model and push settings. The web processes run the match clock.
7. Terminate TLS at the proxy. Forward the original host and upgrade headers, disable response buffering and allow idle time above the 15-second heartbeat. Only set `TRUST_PROXY=1` behind one trusted proxy that overwrites forwarded headers and blocks direct access. This Nginx location belongs inside a TLS server.

```nginx
location / {
  proxy_pass http://127.0.0.1:3000;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_set_header X-Forwarded-Proto https;
  proxy_set_header Upgrade $http_upgrade;
  proxy_set_header Connection "upgrade";
  proxy_read_timeout 90s;
  proxy_send_timeout 90s;
  proxy_buffering off;
}
```

## Release checks

Check health and two snapshots several seconds apart. Confirm that demo advances without viewers. Test public replay with a cursor a few balls behind, then run `npm run test:realtime -- --base-url https://YOUR_HOST --clients 50 --balls 30`. It selects WSS automatically. Check Ask evidence and refusal, delayed commentary, summaries, approved and rejected chat, notifications and offline refresh. Use `npm run test:provider` separately with an approved budget and a dedicated test database. It makes real model calls. Contract, browser and dual suites use local isolated data.

Monitor worst latency, last committed timestamp, database health, socket count, outbox age, job backlog by kind and remaining model budget. Health intentionally returns the fixed contract even when dependencies fail. Budget for permanent history and regular backups.

## Release acceptance and incident response

Use Node 22.13 or later from the repository root. Keep a separate local database ending in `_test`. Run the [local checks](verification.md#commands) first. Use a new output path for each observation. Keep failed runs. The commands below use the production alias and perform public reads only. Run the two load probes sequentially.

```sh
npm run test:public -- https://krikbuzz-live-eight.vercel.app
node --import tsx tests/production-ui.ts https://krikbuzz-live-eight.vercel.app
npm run test:realtime -- --base-url https://krikbuzz-live-eight.vercel.app --clients 50 --balls 30
npm run test:soak -- https://krikbuzz-live-eight.vercel.app test-results/soak.json
vercel daemons inspect simulator
vercel integration resource inspect krikbuzz-postgres
vercel billing usage --json
```

- Use `node --import tsx tests/public-storage.ts` with production POSTGRES_URL in a private shell. The additional read-only [database evidence probe](audit/storage.mjs) uses DATABASE_URL and fixed release ranges. To replay in a new release, update the comparison intervals. Never expose environment values in logs or shell history.
- The separate operator probe `npm run test:live -- https://krikbuzz-live-eight.vercel.app --writes` needs POSTGRES_URL pointing to that exact deployment. It creates synthetic identities, inserts and demotes a test operator, advances one demo ball and submits a real pick. Only add `--public-chat` when authorized to publish one message. Otherwise it checks rejected chat without publishing. If interrupted, inspect the audit account and ensure its role is fan. Do not use real fan identities or clear tables.
- To test a real push use `node --import tsx tests/public-push.ts https://krikbuzz-live-eight.vercel.app --writes`. This creates a synthetic account, registers a temporary Chrome subscription, waits for a natural wicket with the match tab closed, and unsubscribes. Verify visible OS notification behavior separately.
- During a deploy, watch both deployment and daemon IDs. Keep the 30-second termination grace period. On SIGTERM the outgoing clock continues for 25 seconds while the next instance starts. Verify the persisted interval crossing rollout. Never reset a cursor to mask a gap.
- For a stalled feed check daemon readiness, the latest delivery timestamp, due time, connectivity and quotas. If database access fails, restore connectivity before restarting the same image. If only inference fails, check model startup and queued jobs. Recovery uses leases and the same database. Recheck REST against the raw socket after recovery.
- For high latency separate write cadence, live receipt, stored replay and client clock uncertainty. Compare independent network locations and record the affected sequences. Correlate them with gateway, database and client scheduling metrics. Retain both clean and concurrent-load measurements. A passing percentile cannot satisfy a failing maximum.
- Check storage, compute, egress, worker uptime and backups before the event. If capacity is insufficient, arrange additional capacity or migrate the complete database and keep a warm worker before switching traffic. Free-plan exhaustion can suspend service. No recurring paid resources were provisioned in this audit.

## Rollback

Keep the previous compatible immutable image. Migration 012 and the first broadcast tick split the old demo room. A pre-split binary will write BPL into the wrong room. Never promote one after cutover. Roll back code first while preserving the database, channel and signing keys. The current migrations are additive. Check `npm run rebuild`, the last sequence and a reconnect before restoring traffic. For incompatible schemas stop writers and workers, preserve a current backup, restore the pre-release backup into a **separate** database and reconcile newer deliveries, picks and messages before switching. Never reset an active match or reuse sequence numbers.

## Grounding release and migration 014

1. Keep the usual production secrets on the linked project. No new service or credential is required. Use a dedicated test database for validation. Never run the isolated suite against the public database.
2. Run `npm run build`, `npm run cloud:bundle` and `npm run migrate` before switching traffic. The Vercel build already does this. Migration 014 adds QA visibility, reward and coverage views, indexes, commentary metrics and the lease queue timestamp. It enqueues missing lines without changing existing scores, predictions or commentary. Existing users keep their names and histories.
3. Verify both the production alias and the simulator daemon refer to the intended deployment. Check /api/health, two increasing demo cursors, Ask refusal and one completed-over answer. Run `node --import tsx tests/evidence.ts https://krikbuzz-live-eight.vercel.app`. Dispatch the read-only production-50 workflow only after both services are ready.
4. Use a read-only transaction for telemetry. An occasional new pending job is expected. Persistent growth or jobs older than a minute warrant inspection of daemon availability, database locks, budgets and provider errors. Never print credentials, headers, chat bodies or saved questions in diagnostics.

```sql
SELECT * FROM commentary_coverage ORDER BY match_id;
SELECT provider, generated, count(*), max(queue_ms), max(latency_ms),
       sum(validation_failures), sum(retries)
FROM commentary_metrics WHERE created_at > now() - interval '1 hour'
GROUP BY provider, generated;
SELECT kind, count(*), min(queued_at) FROM jobs GROUP BY kind;
```

If the new worker fails, restore the last healthy application and matching daemon while retaining the additive schema. An older application can display the previous combined leaderboard. Recheck outstanding jobs, cursors and rankings after recovery. Never reset sequences or replay settlements by hand. Use [the verification report](production.md) to compare the recovered service.
