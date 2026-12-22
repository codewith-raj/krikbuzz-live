# Deployment and recovery

## Hosted release

[Public match](https://krikbuzz-live-eight.vercel.app) · [Vercel project](https://vercel.com/ritik-rajs-projects-379ff15d/krikbuzz-live) · [Live checks and quota limits](production.md)

1. Link the project with the Vercel CLI. Confirm the project and team before deploying. Use Node 22, Vite and Fluid compute. Keep production database access confined to production. Use a separate database for previews or skip preview deployment. A build runs migrations.
2. Connect Neon Free in Singapore through the Marketplace. The deployment uses the pooled `DATABASE_URL` with verified TLS. The operator checks use `POSTGRES_URL` from that same integration. Never expose either value to Vite client code.
3. Add `JWT_SECRET` (at least 32 random bytes), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to Production. Generate the key pair privately with `npm run vapid`. Use an HTTPS contact URL or monitored mailto URI. Keep signing keys stable across releases. No API token is needed for the embedded model.
4. Run `npm ci`, the checks in the README, `npm run build` and `npm run cloud:bundle`. From the linked root use `vercel deploy --prod`. [vercel.json](../vercel.json) builds Vite, bundles the Node entry and applies tracked SQL under an advisory lock. [api/live.mjs](../api/live.mjs) accepts API requests and WebSocket upgrades. The [daemon image](../Dockerfile.simulator) launches the simulator, private inference and push worker automatically. Confirm both **Match clock online** and **Inference online** in daemon logs.
5. Run the [production checks](production.md). Keep the deployment URL and earlier release ID for recovery. For an optional permanent admin, run the seed as described in step 5 of the Node instructions using the intended production connection in a clean private shell. Never leave admin credentials in the app environment. The public tests use temporary accounts.
6. For rollback, promote a previously verified compatible production deployment from the project dashboard. Confirm both function and daemon revisions, verify score continuity using `tests/public-storage.ts`, check AI and reconnect, and retain the same keys. See the database recovery notes below before any schema rollback.

The [cloud entry](../server/cloud.ts) tails the PostgreSQL outbox per active function instance. The [daemon](../server/daemon.ts) expires the transient outbox window after 90 seconds. Stored deliveries remain available for replay. Use a separate database for the Redis deployment below because its consumer deletes published outbox entries. The cloud model is pinned in the image. The external provider variables and daily request caps below apply to the self-hosted configuration.

## Self-hosted Node or Compose

Use Node 22.13+ or the included two-stage Dockerfile, persistent PostgreSQL 17 and an always-on web process. Set a restart policy and probe `/api/health`. Suspending the host interrupts scoring. Allow up to 20 database connections per process.

1. Run `npm ci && npm run build` or `docker build -t krikbuzz:RELEASE .`. Inject runtime secrets via the host's secret manager. Keep test database credentials out of production.
2. Set `DATABASE_URL` with verified TLS for remote Postgres. Set the same random `JWT_SECRET` of at least 32 bytes and `SEED` on all replicas. For multiple replicas, configure a private authenticated `REDIS_URL` and a unique `REDIS_CHANNEL` per deployment. Synchronize host clocks.
3. Set `LLM_API_KEY`, `LLM_MODEL` and `LLM_BASE_URL` for OpenAI-compatible chat completions with strict JSON schema. Include `/v1` in the base URL. Budget about 27 commentary calls/minute and 38,000/day before retries, plus summaries, Ask and optional moderation. Chat posts directly by default. Enable `CHAT_MODERATION=1` to require the classifier. Allow enough tokens per minute. Configure positive daily attempt limits with `MAX_COMMENTARY`, `MAX_SUMMARY`, `MAX_ASK` and `MAX_MODERATION`. Set a provider spending cap. Check pending jobs before enabling a key because the worker will process the backlog.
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

## Rollback

Keep the previous immutable image. Roll back code first while preserving the database, channel and signing keys. The current migrations are additive. Check `npm run rebuild`, the last sequence and a reconnect before restoring traffic. For incompatible schemas stop writers and workers, preserve a current backup, restore the pre-release backup into a **separate** database and reconcile newer deliveries, picks and messages before switching. Never reset an active match or reuse sequence numbers.
