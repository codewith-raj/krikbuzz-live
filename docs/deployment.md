# Vercel deployment and recovery

The submission uses only the existing Vercel project for application hosting. Retain the production URL, linked Neon Marketplace database and free plan. Use the combined simulator image with bundled Qwen. Leave INFERENCE_EXTERNAL unset on Vercel. Standalone and Redis instructions are for isolated tests only.

## Release gate

Verify the revision of both the gateway and resident process. Check `vercel daemons inspect simulator` for a ready instance, worker logs, plan limits, remaining CPU allowance and database connectivity. Redeploying cannot replenish a quota. When Vercel stops the daemon, gateway recovery only works during active viewing. Require a fresh resident heartbeat and a separate five-minute quiet-window test before claiming unattended operation.

## Release procedure for migration 017

Keep the existing Vercel alias, region, gateway and database. No release has been made for this candidate. The reviewed Vercel team exhausted the free daemon CPU allowance. A deployment alone cannot restore capacity. First confirm continuously available compute, database write/storage allowance and private inference capacity. Never run a browser or socket as a keepalive.

1. On an isolated staging copy, use Node 22.13.1, `npm ci`, `npm run build`, `npm run cloud:bundle`, then `npm run migrate`. Verify migration 016 precedes [017](../migrations/017.sql). The new columns allow old rows and writers. Index creation and column additions need a DDL lock. Check table size and locks, take a current backup and use a quiet maintenance window. Do not run seed or restart-bpl.
2. For Vercel-only deployment after authorization and quota restoration, verify the linked project and intended Git SHA, then deploy the reviewed clean tree with `vercel deploy --prod`. The configured build migrates PostgreSQL. The combined image still starts the gateway-independent Node clock before waiting for Qwen. Confirm one ready instance with `vercel daemons inspect simulator` and check `vercel daemons instances list simulator`. Do not run both automatic and CLI releases of the same change. If monthly capacity cannot cover a continuous service, leave the release blocked. Keep the release on hold if the Vercel daemon is stopped.
3. Configure server-only `DATABASE_URL` with `sslmode=verify-full` for Neon and the same `JWT_SECRET`, `SEED`, `GOOGLE_CLIENT_ID`, `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` as applicable. Keep optional `GEMINI_API_KEY`, `GROQ_API_KEY`, `GEMINI_MODEL`, `GROQ_MODEL` and the separate per-lane caps private. No hosted inference key is needed for a private Qwen benchmark. Avoid values with billing enabled.
4. Check that the replacement logs **Resident committed** with a new sequence before draining the old worker. Confirm `process`, `worker` and `score` are fresh, `producer` is resident, and the audited range has no gateway rows. A process beat alone proves no delivery. Check the last committed gap, pending count, oldest age, retried jobs and exhausted jobs. Old values can be null. The latest 100 completions and latest 100 deliveries use different denominators. A decreasing queue with zero generated and rising templates indicates fallback-only operation. Inspect attempt counters for timeout, pacing, unconfigured routes, budget and validation skips. Confirm a newly generated line in REST and on a second socket.
5. Require the [isolated five-minute check and overlapping test](measurement.md) before release. Repeat on the actual target only when authorized, with confirmed viewer isolation and a read-only count by producer for the exact interval. Verify controlled push, sign-in and device input separately. Stop the rollout if continuity or attribution fails.

For an authorized operator using bound SQL parameters, the following read-only query reconciles ownership and outcomes without question text, credentials or user records.

```sql
SELECT b.producer, count(*) AS total, min(b.seq), max(b.seq),
 count(*) FILTER (WHERE b.commentary IS NULL) AS pending,
 count(*) FILTER (WHERE b.commentary IS NOT NULL AND m.generated) AS ai,
 count(*) FILTER (WHERE b.commentary IS NOT NULL AND NOT m.generated) AS templates,
 count(*) FILTER (WHERE b.commentary IS NOT NULL AND m.generated IS NULL) AS unknown
FROM balls b LEFT JOIN commentary_metrics m USING(match_id,seq)
WHERE b.match_id='demo' AND b.seq > $1 AND b.seq <= $2 GROUP BY b.producer
```

## Fan avatars

[Migration 016](../migrations/016.sql) adds a nullable avatar ID to each account. Existing profiles show initials until a fan selects a portrait. Verify that saving a portrait updates the account button after reload and that **Use initials** clears it. Older clients can still update badges without changing the portrait. Keep the column if rolling back the application.

## Worker handover and checks

1. Use an isolated staging database first. Back up the target and check the release ID. Apply `npm run migrate` once with the intended connection before starting new code. The Vercel build already runs migrations. [015](../migrations/015.sql) adds a single heartbeat row on first tick and nullable timeout attribution. Never reseed the live database.
2. Use the existing Vercel simulator daemon as the sole normal clock owner. Confirm quota and readiness before handover. Start the replacement before stopping a healthy predecessor. During a brief overlap, the same room lock and persisted deadline arbitrate writes. Confirm clock logs and increasing sequences on the replacement. Send SIGTERM to the predecessor and allow at least 35 seconds. A full outage cannot satisfy the three-second limit.
3. Compare `GET /api/health`, `GET /api/freshness` and a demo socket independently. Expect a moving sequence, score age below 3,000 ms, a resident commit within 7,000 ms and a draining queue. The demo commit heartbeat is transactional from 017. A missing or future sample is unknown. If the score is fresh but the worker is stale, close sockets and investigate gateway rescue. Check time synchronization, database latency, lock waits and worker restarts. The 450 ms transaction idle limit can abort transactions on a high-latency link. Test the target region under load.
4. Close test viewers and establish zero other demo sockets from gateway telemetry or isolate the deployment. Run `node tests/clock.mjs http://localhost:3000` locally. On an authorized remote target the probe requires both an explicit URL and a matching origin. It opens no sockets and makes no requests for five minutes. Avoid synthetic keepalives. A shared public site without confirmed viewer counts cannot prove unattended operation.
5. Only after permission for each target, use these commands from a private POSIX shell. Set `origin` to the approved HTTPS origin without a trailing slash. For production it is `https://krikbuzz-live-eight.vercel.app`. Save results outside the working tree or in the ignored directory. Check a new sequence for a validated AI annotation on the socket and in a fresh REST read. Inspect aggregate counters for fallbacks and pending work. Run the physical-device checks below separately.

```sh
: "${origin:?Set the approved target}"
mkdir -p .local
curl -fsS "$origin/api/health"
curl -fsS "$origin/api/freshness"
CLOCK_TARGET="$origin" node tests/clock.mjs "$origin"
npm run test:realtime -- --base-url "$origin" --clients 50 --balls 30
npm run test:realtime -- --base-url "$origin" --clients 100 --balls 30
npm run test:soak -- "$origin" .local/authorized-50.json 50
npm run test:soak -- "$origin" .local/authorized-100.json 100
```

**Rollback** — Bring the previous compatible worker and gateway back together. Confirm the room sequence continues before draining the replacement. Retain additive migrations 015–017. On Vercel use `vercel rollback <previous-compatible-deployment-url>` and check the daemon revision separately. Restoring a stopped worker still requires capacity. Old inserts can omit the nullable column. Do not rewind cursors or restore an old score over newer deliveries. Optional UI diagnostics, chart, estimate and sharing can be isolated using `?matchId=demo&disable=diagnostics,momentum,estimate,sharing` or `disable=all`.

## Isolated worker checks

The [isolated workflow](../.github/workflows/resident.yml) tests the resident image without inference on a disposable database. The [local measurement procedure](measurement.md) tests the worker with private inference. Neither check confirms Vercel runtime capacity. The production build uses the final stage in [Dockerfile.simulator](../Dockerfile.simulator), with the simulator and model together in the configured 1 GiB instance. Verify their combined memory and CPU usage on Vercel before accepting the release.

## Push verification

Compare the deployed public push key with the one paired to the worker's private key. Sensitive production variables can be absent from CLI exports, leaving local defaults in effect. Keep private keys out of logs. Verify a new subscription and a natural wicket with the tab closed. Check [the current audit](verification.md) for known gaps.

## Hosted release

[Public match](https://krikbuzz-live-eight.vercel.app) · [Vercel project](https://vercel.com/ritik-rajs-projects-379ff15d/krikbuzz-live) · [Live checks and quota limits](production.md)

1. Link the project with the Vercel CLI. Confirm the project and team before deploying. Use Node 22, Vite and Fluid compute. Keep production database access confined to production. Use a separate database for previews or skip preview deployment. A build runs migrations.
2. Connect Neon Free in Singapore through the Marketplace. The deployment uses the pooled `DATABASE_URL` with verified TLS. The operator checks use `POSTGRES_URL` from that same integration. Never expose either value to Vite client code.
3. Add `JWT_SECRET` (at least 32 random bytes), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to Production. Generate the key pair privately with `npm run vapid`. Use an HTTPS contact URL or monitored mailto URI. Keep signing keys stable across releases. No API token is needed for the embedded model.
4. Run `npm ci`, the checks in the README, `npm run build` and `npm run cloud:bundle`. Push application changes to the linked main branch. Avoid duplicating this deployment with a second CLI release. The ignore command compares with VERCEL_GIT_PREVIOUS_SHA to skip documentation-only changes when available. [vercel.json](../vercel.json) builds Vite, bundles the Node entry and applies tracked SQL under an advisory lock. [api/live.mjs](../api/live.mjs) accepts API requests and WebSocket upgrades. The [daemon image](../Dockerfile.simulator) launches the simulator, private inference and push worker automatically. Confirm both **Match clock online** and **Inference online** in daemon logs.
5. Run the [production checks](production.md). Keep the deployment URL and earlier release ID for recovery. Do not reseed production. Never leave admin credentials in the app environment. The live write probe creates synthetic accounts, records predictions and demotes the operator. It retains test records. Use the read-only probes for routine checks.
6. For rollback, promote a previously verified compatible production deployment from the project dashboard. Confirm both function and daemon revisions, verify score continuity using `tests/public-storage.ts`, check AI and reconnect, and retain the same keys. See the database recovery notes below before any schema rollback.

The [cloud entry](../server/cloud.ts) tails the PostgreSQL outbox per active function instance. The [daemon](../server/daemon.ts) expires the transient outbox window after 90 seconds. Stored deliveries remain available for replay. Use a separate database for the Redis deployment below because its consumer deletes published outbox entries. The fallback model is pinned in the image.

## AI providers

Set GEMINI_API_KEY and GROQ_API_KEY as hidden server secrets in Vercel Production, then redeploy both the function and daemon. Never prefix keys with VITE_. The [adapter](../server/providers.ts) contacts Gemini 3.1 Flash-Lite first, then Groq GPT-OSS 20B on timeout, quota exhaustion or invalid output. Resident ball commentary tries the bundled private Qwen model first. If the daemon is down, the WebSocket gateway can still generate commentary using the two hosted providers. The standalone Node setup uses the optional OpenAI-compatible adapter as its last step. Explicit block or uncertain verdicts are final. Chat fails closed when no verdict is available.

| Daily attempt budget | Commentary | Summary | Ask | Moderation |
| --- | ---: | ---: | ---: | ---: |
| Gemini | 200 | 40 | 100 | 60 |
| Groq | 20 | 8 | 45 | 25 |

These are daily application ceilings. Set an individual limit such as `MAX_GROQ_COMMENTARY` to zero to disable that provider for that task. Use free-tier projects with billing disabled. Check actual account limits before rollout. The application cannot determine the billing plan from the API key.

PostgreSQL shares the commentary allowance across instances. Two attempts are available at midnight, subject to the daily ceiling. More become available in proportion to elapsed database time. Unused allowance accumulates until day end. Each adapter also limits new lines to two attempts per provider in 30 seconds. At continuous match speed, these limits cannot cover every ball.

The delivery is published independently of the provider call. The worker checks names, outcome and runs before accepting either provider's line. Invalid Gemini text can fall through to Groq within the same 4.8-second deadline. Exhausted budgets, failed validation or a missed deadline produce a labelled template. Compare the sequence in the AI decision log with the WebSocket commentary event and the saved REST ball to verify generation. A template is never counted as an AI line.

Use a dedicated TEST_DATABASE_URL and run npm run test:provider -- gemini or npm run test:provider -- groq for live probes. The failover argument simulates Gemini HTTP 429 and calls Groq. These checks use provider quota. Production logs contain routing events with lane, provider and failure category. Never print keys or request bodies. Rotate a key by replacing its production secret, redeploying, verifying the new secret works, and revoking the old key.

## Isolated local tests with Node or Compose

Use Node 22.13+ or the included two-stage Dockerfile, persistent PostgreSQL 17 and an always-on web process. Set a restart policy and probe `/api/health`. Suspending the host interrupts scoring. Allow up to 20 database connections per process.

1. Run `npm ci && npm run build` or `docker build -t krikbuzz:RELEASE .`. Inject runtime secrets via the host's secret manager. Keep test database credentials out of production.
2. Set `DATABASE_URL` with verified TLS for remote Postgres. Set the same random `JWT_SECRET` of at least 32 bytes and `SEED` on all replicas. For multiple replicas, configure a private authenticated `REDIS_URL` and a unique `REDIS_CHANNEL` per deployment. Synchronize host clocks.
3. Set `LLM_API_KEY`, `LLM_MODEL` and `LLM_BASE_URL` for OpenAI-compatible chat completions with strict JSON schema. Include `/v1` in the base URL. Budget for both active feeds, approximately 38,400 demo balls/day plus tournament balls and retries. Size MAX_COMMENTARY against total volume. The default 42,000 attempts may be insufficient for two feeds. Allow separate capacity for summaries, Ask and mandatory moderation. No environment flag can bypass moderation. Allow enough tokens per minute. Configure positive daily attempt limits with `MAX_COMMENTARY`, `MAX_SUMMARY`, `MAX_ASK` and `MAX_MODERATION`. Set a provider spending cap. Check pending jobs before enabling a key because the worker will process the backlog.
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
- Check storage, compute, egress, worker uptime and backups before the event. If the existing free allocation is insufficient, hold the release and recheck Vercel daemon capacity before switching traffic. Free-plan exhaustion can suspend service. No recurring paid resources were provisioned in this audit.

## Rollback

Keep the previous compatible immutable image. Migration 012 and the first broadcast tick split the old demo room. A pre-split binary will write BPL into the wrong room. Never promote one after cutover. Roll back code first while preserving the database, channel and signing keys. The current migrations are additive. Check `npm run rebuild`, the last sequence and a reconnect before restoring traffic. For incompatible schemas stop writers and workers, preserve a current backup, restore the pre-release backup into a **separate** database and reconcile newer deliveries, picks and messages before switching. Never reset an active match or reuse sequence numbers.

## Grounding release and migration 014

1. Keep the usual production secrets on the linked project. No new service or credential is required. Use a dedicated test database for validation. Never run the isolated suite against the public database.
2. Run `npm run build`, `npm run cloud:bundle` and `npm run migrate` before switching traffic. The Vercel build already does this. Migration 014 adds QA visibility, reward and coverage views, indexes, commentary metrics and the lease queue timestamp. It enqueues missing lines without changing existing scores, predictions or commentary. Existing users keep their names and histories.
3. Verify both the production alias and the simulator daemon refer to the intended deployment. Check /api/health, two increasing demo cursors, Ask refusal and one completed-over answer. Run `node --import tsx tests/evidence.ts https://krikbuzz-live-eight.vercel.app`. The production-50 workflow can trigger rescue scoring. Dispatch it only with authorization after both services are ready.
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
