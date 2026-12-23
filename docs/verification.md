# Submission audit · 23 December 2026 UTC

**NO-GO** · [Local output](audit/dec23/commands.txt) · [Earlier public contracts](audit/dec23/live.txt) · [Timing failure](audit/dec23/production-50.json) · [Commentary sample](audit/dec23/commentary.md)

The local application under test was `f46f184`. The public tests used `1e98261` on Vercel deployment `dpl_8S4ShtpKTJLwYbcXvJTWotD1gHmZ`. The local Ask and accessibility changes have not been deployed. The public worker check returned **stopped, 0 ready, 1 desired**. A connected viewer can trigger overdue deliveries. That does not meet the requirement for unattended simulation. The temporary audit worker is no longer running.

## Evaluation

Estimated **81/100** and **24/30 bonus**. These are engineering estimates. An automated gate may penalize a stopped worker more heavily.

| ID | Status | Evidence and limits | Estimate |
| --- | --- | --- | ---: |
| M1 | PASS locally | Signup, login, expired bearer, duplicate email, role injection, fan denial, administrator action and role recheck. [Contracts](../tests/contract.ts) | 10/10 |
| M2 | FAIL in production | Scoring, extras and cycling passed locally. Continuous production operation requires a resident simulator. [Storage](audit/dec23/storage.json) | 8/12 |
| M3 | FAIL in production | Replay and ordering passed. Four live frames exceeded the deadline on one delivery. [Timing](#realtime) | 13/20 |
| M4 | PASS locally | Concurrent picks, lock on illegal first ball, exact 10, adjacent 3, miss 0, duplicate settlement and separate bonus accounting. [Output](audit/dec23/commands.txt) | 15/15 |
| M5 | PASS on tested paths | One approved public message persisted and arrived. Four rejections returned 422, attempt six returned 429. Only the approved message appeared. QA history is hidden. [Public run](audit/dec23/live.txt) | 10/10 |
| M6 | FAIL unattended | Both local 500-case evaluations passed. Worker downtime prevented fresh commentary. [AI results](ai-evaluation.md) | 13/18 |
| M7 | PASS locally | Build, lint, types, SQL-backed contracts and 22 browser tests passed. Production recovery remains an operational risk. | 12/15 |
| G1 | PASS locally | Two processes with Redis, failover, replay across instances, single settlement. Production uses PostgreSQL outbox polling. | — |
| G2 | PASS with worker | Eight retained public summaries had three highlights each. Fresh summaries depend on the worker. [Earlier AI checks](audit/dec23/ai.txt) | — |
| Offline | PASS | Offline reload and reconnect passed. Public test also confirmed disabled picks and catch-up. | 10/10 |
| Voice | PASS automated | Editable transcript, submit and microphone denial passed. Physical microphone on this version **NOT TESTED**. | 7/10 |
| Push | PASS with worker | Chrome received a real background wicket locally. Earlier production retry reached sequence 38263 after correcting the temporary worker's mismatched VAPID keys. Visible OS banner and Safari **NOT TESTED**. | 7/10 |

## Commands

[Captured terminal output](audit/dec23/commands.txt) includes warnings, test names and latency samples. The database suites used isolated schemas in a dedicated test database. No destructive production test ran.

| Command | Status | Observed output |
| --- | --- | --- |
| `npm run lint` · `npm run typecheck` | PASS | Both exited 0 |
| `npm test` | PASS | 15 passed, 0 failed |
| `npm run test:contract` | PASS | Next ball arrived before commentary release. Test double annotated 125 of 125 sequences |
| `npm run test:dual` | PASS | Sequences 1–7, single settlement, failover |
| `npm run test:scheduler` · `npm run test:season` | PASS | Midnight, resume, 60 BPL slots, two RSC finals, BPL match 60 at delivery 12928 |
| `npm run test:cloud` | PASS | Stalled lock released, three overlapping renewals, 100 concurrent replays |
| `npm run test:grounding` · `npm run test:ai:live` | PASS | Each 360 supported and 140 refused or clarified. Raw Qwen labels 221/330 |
| `npm run test:commentary` · `npm run test:provider` | PASS | Nine outcomes, invalid output, outage, expired lease recovery and Qwen integration |
| `npm run test:push` | PASS | One background wicket with match tab closed. Chrome retained zero OS notifications |
| `npm run build` · `npm run cloud:bundle` | PASS | Vite and server bundle completed |
| `npm run test:e2e` | PASS | 22 passed in 2.7 minutes |

At 360 and 390 px the [mobile tests](../tests/browser.spec.ts) used Tab, Enter and Escape to recover from a 503 and operate the scorecard. They checked the loading status, empty recent results, focus outline and return, dialog name, live region, question label and overflow. The wider matrix covered 320, 375, 414, 768, 1024, 1280, 1440 and 1920 px. Physical screen-reader output and exhaustive testing of all controls on every device are **NOT TESTED**.

## Realtime

The two local loads overlapped on the same isolated PostgreSQL server with a local Qwen commentary worker. Each measured 30 common live balls and reconciled replay with REST. Five clients in each cohort recovered three deliveries apiece and resumed live play.

| Environment | Live samples | p50 / p95 / p99 | Max latency | Max ball gap | Status |
| --- | ---: | --- | ---: | ---: | --- |
| Local 50 | 1,500 | 35 / 69 / 74 ms | 75 ms | 2,371 ms | PASS |
| Local 100 | 3,000 | 41 / 79 / 84 ms | 92 ms | 2,371 ms | PASS |
| [Earlier public baseline](audit/dec23/baseline.json) | 7,485 | 162.5 / 193.5 / 224 ms | 464.5 ms | 2,472 ms | FAIL commentary, 0/150 at cutoff |
| [Public 1e98261, 50 clients](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51300583865) | 7,435 | 270 / 395 / 416 ms | 1,906 ms | 3,196 ms | FAIL timing |
| Current local version on production, 50 and 100 clients | — | — | — | — | NOT TESTED pending deployment |

The public 30-ball step passed. The six-minute step failed. Of 7,450 deliveries, 15 were replayed. No missing, duplicate, unordered or unexpected disconnect events were observed. The peak with clock uncertainty was 2,016 ms. Sequence 38370 arrived in 250–1,906 ms across clients. The longest persisted gap ended at sequence 38307. The evidence does not isolate a root cause. The public probe used the temporary Windows worker, including a handover during the run. See [raw events](audit/dec23/production-50.json) and [measurement method](measurement.md).

## Storage and operations

- [Before](audit/dec23/storage-before.json) there were 2,058 commentary jobs older than one minute. [With the audit worker](audit/dec23/storage.json) there were zero at the sampled instant. Production history through sequence 38210 rebuilt exactly. A separate staging restart recovered sequence 3 through 6 with a 4,460 ms gap including forced downtime. [Earlier local output](audit/dec23/local.txt)
- A suspended function held a publication lock and the match list timed out after 65 seconds. The worker now handles stale jobs, and transactions have an idle timeout. [Regression test](../tests/cloud.ts)
- Neon was reachable and migration 014 was present. The Vercel billing snapshot reported 142.76/360 GB-hours of function memory and 1.256/4 CPU hours. Daemon quota exhaustion was **not confirmed**. The reason for zero ready instances remains unresolved.
- After deployment, verify the alias and worker, run `node tests/clock.mjs` without a viewer, then run `npm run test:realtime -- --base-url https://krikbuzz-live-eight.vercel.app --clients 50 --balls 30` and repeat with `--clients 100`. Run the sustained [workflow](../.github/workflows/production-50.yml) and keep failed measurements. [Deployment runbook](deployment.md)
