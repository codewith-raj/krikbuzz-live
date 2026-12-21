# Always-on deployment

Use Node 22.13+ or the included two-stage Dockerfile, persistent PostgreSQL 17 and an always-on web process. Set a restart policy and probe `/api/health`. Suspending the host interrupts scoring. Allow up to 20 database connections per process.

1. Run `npm ci && npm run build` or `docker build -t krikbuzz:RELEASE .`. Inject runtime secrets via the host's secret manager. Keep test database credentials out of production.
2. Set `DATABASE_URL` with verified TLS for remote Postgres. Set the same random `JWT_SECRET` of at least 32 bytes and `SEED` on all replicas. For multiple replicas, configure a private authenticated `REDIS_URL` and a unique `REDIS_CHANNEL` per deployment. Synchronize host clocks.
3. Set `LLM_API_KEY`, `LLM_MODEL` and `LLM_BASE_URL` for OpenAI-compatible chat completions with strict JSON schema. Include `/v1` in the base URL. Budget about 27 commentary calls/minute and 38,000/day before retries, plus summaries, Ask and moderation. Allow enough tokens per minute. Configure positive daily attempt limits with `MAX_COMMENTARY`, `MAX_SUMMARY`, `MAX_ASK` and `MAX_MODERATION`. Set a provider spending cap. Check pending jobs before enabling a key because the worker will process the backlog.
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

Keep the previous immutable image. Roll back code first while preserving the database, channel and signing keys. Both migrations are additive. Check `npm run rebuild`, the last sequence and a reconnect before restoring traffic. For incompatible schemas stop writers and workers, preserve a current backup, restore the pre-release backup into a **separate** database and reconcile newer deliveries, picks and messages before switching. Never reset an active match or reuse sequence numbers.
