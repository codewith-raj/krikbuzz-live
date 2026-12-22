# Public verification

[Play Krikbuzz Live](https://krikbuzz-live-eight.vercel.app) · [Health](https://krikbuzz-live-eight.vercel.app/api/health) · [Match snapshot](https://krikbuzz-live-eight.vercel.app/api/matches) · [Deployment details for the team](https://vercel.com/ritik-rajs-projects-379ff15d/krikbuzz-live/99swdSsxPtG4xN3B2YYq2R1gLgFL)

Tested on 21 December 2026 from Windows with Node 22.13.1 and Chrome. The Vercel Hobby function and simulator run in Singapore with persistent Neon Free PostgreSQL. Public reads use the ordinary HTTPS alias without a deployment token. Application source is recorded in local commit `03dc359`. The evidence and test harness have separate commits.

## Public WSS results

Each row covers 50 concurrent clients receiving the same 30 new deliveries, cross-checked against REST. Each row had zero misses, duplicates or out-of-order deliveries. Times are milliseconds. The last column adds the clock uncertainty to the worst sample.

| Release and raw evidence | Sequences | Samples | p50 | p95 | p99 | Max | Uncertainty | Max + uncertainty |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| [Earlier build, failed](proof/public/prior-failed-load.json) | 75–104 | 1,500 | 163.5 | 667.5 | 2,196.5 | 7,565.5 | 69.5 | 7,635 |
| [Deployed build, passed](proof/public/load.txt) | 381–410 | 1,500 | 117 | 161 | 175 | 203 | 64 | 267 |
| [Same build, passed again](proof/public/repeat.txt) | 511–540 | 1,500 | 109.5 | 150.5 | 197.5 | 415.5 | 64.5 | 480 |

The earlier maximum exceeded one second. Concurrent downloads and an earlier 145 ms polling interval differed from the final runs. Their individual impact was not isolated. The final cloud outbox poll runs every 85 ms plus query time while rooms are active. Inter-ball gaps were 2,265–2,278 ms and 2,265–2,271 ms. In each passing run five disconnected clients recovered three deliveries apiece and continued live. The logs include individual misses and maxima. [Clock and replay methodology](measurement.md) explains uncertainty and excludes historical frames. These are finite observations from one network.

## Functional evidence

- [Public API and raw sockets](proof/public/contract.txt) passed authentication, role checks, an authorized advance, exclusive replay, errors, pick settlement and rank, accepted chat with history and broadcast, abuse rejection, throttling, grounded Ask and summaries. Temporary verification accounts were removed.
- [Read-only Neon check](proof/public/storage.txt) found 532 unique consecutive sequences from 1, 532 annotated deliveries and 17 reports at one snapshot. Replaying cycle 9 from stored deliveries reproduced the full score projection. The database retained earlier sequences across releases.
- [Public AI results](proof/public/ask.txt) covered eight intents against freshly fetched ball records at each answer cutoff, unsupported scope and an instruction to fabricate a total. A separate window had 147/147 annotations after excluding the three newest deliveries. All eight recent AI summaries had three highlights. The [isolated provider check](proof/provider.txt) also used real Qwen weights.
- [Chrome](proof/public/browser.txt) passed keyboard checks, ten seconds disconnected with the other tab active, catch-up, evidence, offline refresh, disabled writes and online recovery. Review [360 px](proof/public/360.png), [390 px](proof/public/390.png), [768 px](proof/public/768.png), [1440 px](proof/public/1440.png), [recap](proof/public/recap.png) and [evidence](proof/public/evidence.png).
- [Fan actions](proof/public/fan.txt) passed a delayed snapshot, signup with a pending pick, lock, settlement, sign-out, login and rejected chat. The first voice harness failed to insert a transcript. An explicit browser script fixed the harness and exercised editing, real Ask and permission denial. Physical microphone capture remains unverified.
- [Background push](proof/public/push.txt) registered in Chrome, closed the match tab, observed one fulfilled service worker notification call for live wicket 401 and unsubscribed. Physical OS banner appearance and prolonged silence after unsubscribe were not observed.
- [Local contracts](proof/contract.txt) exercise races, missing publishes, role injection, retries, quotas and deterministic scoring. [Redis failover](proof/dual.txt) exercised two local Node processes, restart and switching instances. The public deployment uses the PostgreSQL outbox. No production fault injection, test schema resets or public Redis failover were performed.

## AI behavior and limits

The [daemon](../server/daemon.ts) runs [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) through llama.cpp on loopback. The [build](../Dockerfile.simulator) verifies the pinned [Q4_K_M weights](https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF) by SHA-256. There is no metered LLM endpoint. Separate Ask and moderation consumers and background jobs share two inference slots and the daemon CPU. The model selects constrained choices and can misclassify intent or chat. Explicit stat requests can override a conflicting prediction and display **Checked lookup**. Statistics, names and evidence always come from the scorebook. Unavailable inference gives local lookup and basic text, and chat runs without filtering by default. Set `CHAT_MODERATION=1` to block rejected or uncertain chat.

[Vercel Hobby daemon quotas](https://vercel.com/docs/daemons/limits) are shared across the team. Either 5 active CPU-hours or 420 GB-hours of provisioned memory per month can stop the daemon. At 1 GiB, memory alone prevents a full month of continuous operation. Inference may exhaust CPU earlier. [Neon Free](https://neon.com/docs/introduction/plans) also limits compute, storage and transfer. Check both dashboards before judging. If the daemon stops while the database and function are available, connected sockets can still advance overdue deliveries. Unattended scoring, inference and push require the daemon. [WebSocket connections](https://vercel.com/docs/functions/websockets) close at the function duration limit, configured here as 300 seconds. The client reconnects using its saved cursor.

## Repeat the checks

Run after `npm ci` on a machine with Chrome. The following PowerShell commands use the public alias and require no operator access. Avoid simultaneous load tests and manual simulation.

```powershell
$origin = 'https://krikbuzz-live-eight.vercel.app'
Invoke-RestMethod "$origin/api/health"
npm.cmd run test:public -- $origin
node --import tsx tests/evidence.ts $origin
npm.cmd run test:realtime -- --base-url $origin --clients 50 --balls 30
```

The following checks are for the project operator only. Verify the linked project, HTTPS origin and production POSTGRES_URL refer to this same deployment. The first check uses a read-only transaction. Commands with `--writes` create temporary random identities, exercise real interactions and clean up their own records. The contract run includes a real admin delivery and a visible chat message. The push test waits for a natural wicket. Run sequentially outside a judging session.

```powershell
vercel.cmd env run -e production -- node --import tsx tests/public-storage.ts
vercel.cmd env run -e production -- node --import tsx tests/live.ts $origin --writes
vercel.cmd env run -e production -- node --import tsx tests/public-fan.ts $origin --writes
vercel.cmd env run -e production -- node --import tsx tests/public-push.ts $origin --writes
```

See [deployment and recovery](deployment.md) and the [full checklist](acceptance.md).
