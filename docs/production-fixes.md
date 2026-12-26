# Reliability checklist · base 48608a0
- [x] Read brief, trace cloud, daemon, standalone and browser paths. Read-only production observations and isolated baseline.
- [x] Persist clock ownership, distinguish heartbeats, avoid poll drift, verify stall, restart and handover.
- [x] Local inference first, validate output, bound work and measure fallbacks.
- [x] Verify unattended clock for five minutes with no viewers.
- [x] Check 50 and 100 clients, sustained replay, Qwen throughput and latency.
- [x] Fix public labels, highlights, in-place annotation and avatar fallback.
- [x] Run migration, regression, local release checks and diff review. See below for unexecuted hosted gates.
- [ ] Hosted validation requires separately authorized resident capacity and release.

## Local release candidate · 26 December 2026 UTC

**Local application checks passed. Hosted submission remains blocked.** The working tree is based on 48608a0. No remote changes were made. The production sample and local tests used different infrastructure. These are independent gates, not measurements of a production speedup.

| Check | Before | Final local result |
| --- | --- | --- |
| Unattended demo | Earlier hosted check stalled. Current inspection found 0/1 daemon instances | [Zero sockets for 300.101 s](audit/resident/quiet.json). 133 new balls, sequences 1 → 134, three fixtures. All 134 rows came from the resident. First gap 2,260 ms, maximum 2,284 ms. Start and end ages 982 and 558 ms |
| Connected demo | Earlier local overlapping trial peaked at 224.5 ms | Final overlapping run peaked at 118.5 ms, upper estimate 121 ms |
| Model and templates | Hosted sample 0 AI and 100 templates. First complete local trial 462/472 demo lines generated | [466/466 demo](audit/resident/trace.json), 121/121 BPL and 16/16 RSC generated. 603 unique deliveries in total, zero templates, pending or unknown |
| Jobs | Hosted queue empty despite fallback-only output. Local stale recovery took 48,297 ms during startup | Median demo wait 62 ms, p95 203 ms, maximum 313 ms. Zero outstanding at final sample |
| Match identity | Internal cycles 107 and 500 leaked into public numbering | RSC match 6 and demo match 32 tested independently of storage IDs |
| Regression | 16 unit and 24 browser checks | 19 unit and 25 browser checks. See [commands and retry log](audit/resident/checks.txt) |

### Live frames and replay

[Short probes](audit/resident/short.json) ran sequentially, then both sustained cohorts ran together against the same loopback gateway with one extra observer. Latencies below are in milliseconds. Loopback short probes assume the same clock. Sustained probes sampled PostgreSQL clock offset. Replay counts are separate from live timing.

| Clients | Duration or balls per client | Live frames | Replay | Median | p95 | p99 | Max | Clock allowance | Longest stored gap |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 50 | 30 balls | 1,500 | 15 | 36 | 81 | 93 | 94 | 0 | 2,264 |
| 100 | 30 balls | 3,000 | 15 | 47 | 79 | 81 | 82 | 0 | 2,281 |
| [50](audit/resident/soak-50.json) | 900.173 s | 19,870 | 30 | 37 | 82.5 | 88 | 118.5 | 2.5 | 2,302 |
| [100](audit/resident/soak-100.json) | 900.359 s | 39,770 | 30 | 37.5 | 83.5 | 88.5 | 117.5 | 2.5 | 2,302 |

Both sustained cohorts followed sequences 70–467 across seven fixtures and 12 innings changes. Each had ten deliberate disconnects. The clients renewed 143 and 292 connections respectively. Across 59,700 expected receipts, 59,640 were live and 60 replayed. Zero missing, duplicate, out-of-order or late frames and zero unexpected disconnects. The maximum continuous arrival gap was 2,349 ms. Including deliberate outages the longest gap was 8,587 ms.

### Commentary and capacity

The real Qwen2.5-0.5B-Instruct Q4_K_M run used llama.cpp 13565 (223a76a1f), three CPU threads, two slots and a 4,096-token context on a Ryzen 5 5600H. The local model process averaged [1.024 CPU cores over 1,058.559 seconds](audit/resident/capacity.json). Its lifetime peak working set was 897.4 MiB. The audited ball timestamps span 1,050.425 s, yielding approximately 0.574 validated lines/s across all rooms. This measures sustained demand in that window, not a saturation benchmark. The bundled Vercel process uses one model thread and requires its own test.

The [sequence trace](audit/resident/trace.json) includes demo balls 2–467 over eight cycles. Each had exactly one local attempt and one validated result. The observer, fresh REST history and database agreed for every demo annotation. Across all comparable pairs 465 arrived before the next ball and zero arrived later. Sequence 467 had no successor in the window. Tournament totals are database aggregates. The 14 AI summary records are separate from delivery totals. There were 396 distinct sentences among the 466 demo lines. The server supplies the subject name. Qwen decodes the rest under a delivery-specific grammar before an independent validation step. This limits wording and can repeat phrases. The fallback path makes no claim of model authorship.

| Demo work in ms | Median | p95 | p99 | Maximum |
| --- | ---: | ---: | ---: | ---: |
| Queue | 62 | 203 | 280 | 313 |
| Model path | 449 | 847 | 1,163 | 1,222 |
| Ball timestamp to enriched socket text | 570 | 1,008 | 1,308 | 1,464 |

The subsecond delivery gate applies to the immediate score frame. A later AI annotation can take longer. Examples from the observer include “Tejas Soni bowls Ishan Shah.” (8), “Tejas Soni bowls a wide to Ritik Raj.” (9) and “Ritik Raj hits a six off Ved Singh.” (19).

In the separate offline-model run, the most recent 100 deliveries had 100 templates, zero generated and zero pending. Of these, 98 local attempts were unavailable and two skipped a busy or cooling route. Both hosted routes were unconfigured for all 100. The clock kept scoring. The [forced outage](audit/resident/handover.json) deliberately terminated every producer in a separate schema. Health stayed OK while scoring stalled. Recovery preserved the cursor and exposed the 10,352 ms gap.

### Changes to inspect

- Clock, publication and diagnostics span server/daemon.ts, game.ts, realtime.ts, app.ts, cloud.ts, freshness.ts and [migration 017](../migrations/017.sql). PostgreSQL controls deadlines, row locks and transactional attribution. Process freshness is independent of commit freshness.
- Delivery work spans jobs.ts, scheduler.ts, providers.ts, inference.ts, ai.ts and ball-line.ts. Current balls take priority over historical catch-up. A compact delivery constrains generation. Validation and attempt ownership gate persistence. Factual reports survive model failure.
- Historical identity and evidence use shared/cricket.ts, server/routes.ts and the selected snapshot. shared/annotations.ts and client/live.ts reconcile early, repeated and delayed frames. Account initials survive broken portrait assets.
- The [source manifest](audit/resident/candidate.json) lists changed source, configuration, deployment and test files. See the [architecture](../ARCHITECTURE.md), [runbook](deployment.md), [measurement protocol](measurement.md), [walkthrough](recording.md), [README](../README.md) and [acceptance report](acceptance.md).

## Findings in order

1. The baseline starting at 48608a0 passed the lockfile install, lint, typecheck, build, 16 units, contract, cloud, commentary and 24 browser checks. Local edits overlapped the last browser case and the server logged clock retries, so treat that browser run as provisional. The clean rebuilt browser rerun is the release check. Production reported a fresh score but an unknown worker, zero generated and 100 fallback lines. The Vercel CLI showed 0/1 instances and exhausted monthly Hobby daemon CPU. HTTP success alone cannot prove ownership.
2. An earlier isolated cold-start clock with no model moved 1 → 134 in 300.217 s, crossing three fixtures. All 134 rows were resident-owned, zero upgrades and a maximum gap of 2,285 ms. In a separate crash the sequence stayed fixed even after repeated HTTP reads. The outage gap is reported separately.
3. Aborted the initial load attempt to correct startup starvation. During that run the first 39 finalized demo lines included 18 validated generations, 6 timeouts, 14 cooldown/busy skips and one stale recovery after 48,297 ms. Historical tournament jobs had current enqueue times. They now enter a separate backfill path. The original 1,600 ms local timeout also proved too short for simultaneous rooms.
4. A subsequent run passed both short probes but a model timeout on demo ball 125 at innings completion and a cooldown skip on 127 prompted further tuning. The immediate report now commits first, summary inference gives pending delivery jobs a head start, and the local-only path uses more of the existing 4,800 ms envelope.
5. An initial typecheck caught an excess property on a test fixture. The corrected fixture passed typechecking. The cutover test mocked the application clock. Its historical test records now explicitly carry the intended timestamp because PostgreSQL supplies live time. Added a 20-row fixture check. All original scheduler assertions passed on rerun.
6. The first browser rerun passed 23/25. Starting a new Ask request now clears the archived selection flag. The failed-image case blocks the service worker in that single browser context so the image fails at the network layer. It asserts that the route fired, the preview fell back to initials and the saved account still showed initials. All 25 tests passed after a new build. Other contexts still verify real service-worker caching.
7. The first full overlapping run, prior to final timeout tuning, measured 224.5 ms and 224 ms worst live latency for 50 and 100 clients respectively. Each replayed 30 frames. There were no sequence issues, late deliveries or unexpected disconnects. The resident generated 462/472 demo and 36/36 concurrent RSC lines. Ten demo lines used templates. This is a separate trial from the final audit.
8. The first attempt to launch final checks after a sandbox change timed out connecting to local PostgreSQL. The authorized loopback rerun detected the intentional crash and confirmed the replacement committed before the old process drained. No public database, external provider, public workload or user notification was used for these probes.

## Scope and verification boundaries

- Vercel-only follow-up, 26 December 2026 at about 18:57 UTC. The linked production daemon still reported Stopped, 0/1 ready and no live instances. The API returned OK. Freshness showed sequence 43,894, age 1,905 ms, unknown worker, zero generated and 100 fallback lines. This sample does not establish the writer or prove unattended scoring. The follow-up confirmed the stopped state. The earlier CLI inspection supplied the quota reason. No deployment, remote migration or public load test was performed.

- Hosted snapshot on 26 December 2026 UTC, before edits. Repository and live deployment used 48608a04d405218b4e6a09e8bd42f2ddaa6bf39b. Vercel deployment dpl_FZPFBWYgqK7HRUh9s1PqC7dUAGNc. The read-only freshness sample showed demo sequence 42,089, age 1,990 ms, unknown worker, no pending job and 100/100 templates. No public viewer count or per-attempt counters were available. The exact production failure mix cannot be recovered from those rows. CLI inspection confirmed the monthly five CPU-hour limit stopped the simulator. The stopped process also hosted the private model. The two default hosted commentary budgets together allow at most 220 attempts per day versus 38,400 demo balls per day at 2,250 ms, before tournament load and retries. No assumption that the defaults match private production overrides.
- Hosted login, real Gemini and Groq requests, production push, physical voice capture, device screen readers, monthly capacity, uninterrupted long-term uptime and a new deployed soak remain unverified. Fixture Google tokens, mocked hosted responses, a real disposable Chrome push subscription and browser speech doubles were used separately. Chrome resolved showNotification with the tab closed and retained zero OS notices. This cannot prove lock-screen display. Apple push was not tested.
- The Linux supervisor check could read the unit files in WSL, but failed executable checks for /usr/bin/node and /usr/local/bin/llama-server. Neither Docker nor Podman was available. No Linux boot, container start, CI dispatch or remote migration was performed. Use the isolated workflow and [release procedure](deployment.md) on an approved target before cutover.
- Hosted reliability still needs independent compute, a PostgreSQL plan able to sustain the actual writes and storage, and inference in the deployment region. A separate realtime success cannot clear the quiet gate. No automatic keepalive or synthetic viewer has been added.

## Local regression gates

The additional restart and stall fixtures intentionally created gaps of 3,729 and 4,172 ms. All three injected outages exceeded the normal three-second target. A single stopped host cannot cover its own downtime.

The [command log](audit/resident/checks.txt) retains retries and selected output. [Changed-file hashes](audit/resident/candidate.json) identify the working tree over the recorded base with LF normalization. Recorded tests use Windows, Node 22.13.1, isolated PostgreSQL 17 schemas and a random Redis channel. The test suite uses both browser doubles and real headless Chrome.

| Gate | Local status | Evidence |
| --- | --- | --- |
| Lockfile, lint, typecheck, Vite and cloud bundle | PASS | npm ci, lint, typecheck, build, cloud:bundle |
| Unit and API | PASS | 19 unit tests. Health, authentication, roles, prediction races and scoring, chat moderation, quota and reactions, reports and replay in test:contract |
| Storage, scheduler and season | PASS | Upgrade with preserved 016 records. Repeat migration. Full 60-match season and both competitions rolling over. Scheduler cutover rerun passed |
| Gateway and Redis | PASS | 100 replay connections, two gateway recovery, renewed sockets, dual Redis instances and single settlement |
| Chat and inference fault tests | PASS | 16 blocked, 13 benign rule cases, safe outage behavior, hosted adapter doubles, late response fencing and backfill |
| Deterministic Ask | PASS | [500/500](audit/resident/ask-local.md) including 360 supported and 140 refusals or clarifications. Pinned over and bowler tests passed |
| Local Qwen Ask and provider | PASS | [500/500 final checks](audit/resident/ask-qwen.md), including 360 supported and 140 refusals or clarifications. Raw model intent agreed on 221/330 labels (67.0%). All 330 requests returned. Nine delivery outcomes passed the separate provider test |
| Browser | PASS | 25/25 including desktop and mobile layouts, two tabs, evidence, history, ten-second reconnect, avatars, predictions, chat, offline reload and editable voice transcript |
| Controlled push | PASS for Chrome delivery | One live wicket through the push network with the local test tab closed. No retained OS notices |
| Model-free clock | PASS | [Quiet](audit/resident/quiet.json) and [crash and overlap](audit/resident/handover.json). The deliberate outage lasted 10,352 ms between balls. All other measured handover gaps were 2,250–2,262 ms |
| Container and host | NOT TESTED | Workflow YAML parsed. Host prerequisites were unavailable. No hosted evidence for this build |

Reproduce after the [database setup](../README.md#run-locally). Commands with a live model, clock or many clients are listed in [measurement](measurement.md) and must run separately from the quiet check.

```sh
npm ci --no-fund --no-audit
npm run lint
npm run typecheck
npm run build
npm run cloud:bundle
npm test
npm run test:contract
npm run test:cloud
npm run test:commentary
EVAL_DIRECTORY=.local/fixes npm run test:grounding
npm run test:moderation
npm run test:scheduler
npm run test:season
npm run test:fixes
npm run test:dual
npm run test:e2e
node --import tsx tests/google.ts
node --import tsx tests/details.ts
npm run test:push
```

Use a disposable test browser for push. It contacts the browser push network with throwaway VAPID keys. For deployment, rollback and controlled checks see the [runbook](deployment.md). Record HTTP reachability, resident scoring, socket fan-out and generation as independent gates.
