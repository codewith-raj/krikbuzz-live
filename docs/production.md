# Production verification

**23 December 2026 UTC** · [Current audit](verification.md) · [Failed production timing](audit/dec23/production-50.json) · [Stored commentary](audit/dec23/commentary.md)

The following results are historical and cover the deployment on 22 December 2026 UTC.

[Live demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) · [Current acceptance matrix](acceptance.md) · [Reproduce locally](ai-evaluation.md) · [Deployment procedures](deployment.md)

## Final deployment · d499be5

[GitHub Actions run](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51200872970) · [Full artifact](audit/grounding-50-deployed.json) · [Live checks](audit/grounding-deployed.txt) · [Build configuration change](https://github.com/codewith-raj/krikbuzz-live/commit/d499be5ff572a091212a366a20f122d77304a518)

A documentation push unexpectedly rebuilt the application because .vercelignore removed Git metadata before the comparison against the previous deployment. The adjusted filter keeps this context for the build. Docker still excludes Git, and the public build serves dist. The application code and migrations are identical to abdca59. The production alias and simulator both reported ready for `dpl_GMx7F31Egrc98nPkEm2qpit8v5X4` before this repeat.

| Measurement | Final 50-client check starting 23:45:46 UTC |
| --- | --- |
| Duration and range | 360.576 seconds, 33583–33737 inclusive |
| Scope | 155 deliveries per client, four fixtures, five innings changes |
| Delivery integrity | 7,735 live and 15 replay frames, zero missing, duplicates or ordering errors |
| Connection handoff | Five forced disconnects, 45 overlapping renewals, zero unexpected disconnects |
| Live median / p95 / p99 | 135 / 161 / 174 ms |
| Peak live latency | **431 ms**, **548 ms** with 117 ms clock allowance |
| Maximum gap | 2,385 ms persisted, 2,692 ms uninterrupted receive, 8,257 ms including forced cuts |
| Commentary | 155/155 at cutoff and on an independent REST reread |

Chrome repeated the keyboard, responsive, offline and reconnect checks. The thirteen demo probes passed again. The last completed over at 33589 had zero wickets across seven events including a wide. The BPL fixture awaiting its first ball correctly excluded the previous cycle. RSC score, Hinglish individual runs and Hindi last-over wickets matched stored records. Deployment logs showed 16 Gemini Ask decisions. The read-only storage test found every sequence from 1 to 33,632 and reconstructed the current score. Ranking checks passed again for all three rooms. These checks do not repeat authenticated writes or a manual microphone test.

## First run of the application changes · abdca59

The Vercel alias and simulator reported ready for deployment `dpl_GLtx5Merz45z3wD2ovXWVrG7yVuW` at [abdca59](https://github.com/codewith-raj/krikbuzz-live/commit/abdca5957af9f358bddcceabb37f6f640bdc4303). The [read-only workflow](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51199087214) connected 50 clients to demo at 23:35:35 UTC. [Download or inspect the per-client and per-delivery data](audit/grounding-50.json).

| Measurement | Current 50 clients | Earlier [100 clients](audit/soak-renewal-100.json) |
| --- | ---: | ---: |
| Commit | abdca59 | 76da9ff |
| Elapsed | 360.499 s | 1801.882 s |
| Sequence range | 33321–33475 | 30304–31077 |
| Deliveries per client | 155 | 774 |
| Live frames / replay frames | 7,735 / 15 | 77,330 / 70 |
| Missing / duplicate / order errors | 0 / 0 / 0 | 0 / 0 / 0 |
| Unexpected disconnects | 0 | 0 |
| Forced disconnects / overlapping renewals | 5 / 45 | 20 / 680 |
| Fixtures / innings changes | 3 / 4 | 13 / 25 |
| Median / p95 / p99 live latency | 157 / 183 / 192 ms | 121 / 145.5 / 153 ms |
| Maximum live latency | **397 ms** | **418 ms** |
| Clock allowance / maximum with allowance | 132 / **529 ms** | 106.5 / **524.5 ms** |
| Maximum persisted gap | 2,399 ms | 2,383 ms |
| Maximum uninterrupted receipt gap | 2,604 ms | 2,630 ms |
| Maximum gap including forced cuts | 8,116 ms | 9,984 ms |

The [probe](../tests/soak.mjs) establishes a common start after every client completes initial replay. Each application stream must match the ordered REST interval, including original timestamps. Live latency uses the arrival time and the recorded timestamp adjusted by nearby server clock samples. The allowance includes sample uncertainty and offset drift. Recovery frames count toward completeness and are excluded from live latency. Clients use the production handover code over raw WebSockets. These figures describe application deliveries after overlap reconciliation. They do not establish an unlimited uptime guarantee. The [longer run](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51176479097) tested an earlier release under different conditions.

## Application checks

- [Public transcripts](audit/grounding-production.txt) include before and after answers, the thirteen-query reconciliation, REST guards, Chrome checks and offline recovery. The owner confirmed the microphone transcript and answer on this version. Vercel logs showed ten Gemini Ask decisions. No production fallback was forced.
- [Database snapshot](audit/grounding-db.json) used a read-only repeatable-read transaction. Migration 014 was present. The three public leaderboards agreed with settled runs after excluding explicitly marked accounts. Five accounts were marked. All 36,326 balls had commentary at that snapshot. Of the first 47 instrumented jobs, 38 generated lines passed and nine used fallback. The snapshot reflects the local provider lane. Earlier lines have no provider attribution.
- At the workflow cutoff 154/155 measured balls had commentary. A separate REST check at 23:42:05 UTC confirmed 155/155 with matching sequences, cycles and timestamps. The score stream did not wait for that final line.
- [Isolated tests](audit/grounding-checks.txt) verified the local provider, mocked upstream errors, concurrency, Redis switch and restart, browser push, speech UI, standings and season transitions. Production keys were listed but unavailable to the local provider process. A fresh direct Groq check remains open. Current authenticated public writes and an OS-level notification were not tested.

To repeat the 50-client read-only measurement after verifying the production alias and daemon, dispatch `gh workflow run production-50.yml --ref main`. The default production-soak workflow remains a separate 30-minute 100-client check. Retain the commit, deployment ID and artifact together.

## Earlier production audits

[Live demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) · [Acceptance report](acceptance.md) · [Runbook](deployment.md#release-acceptance-and-incident-response)

**100 clients passed on [dce04f9](https://github.com/codewith-raj/krikbuzz-live/commit/dce04f9797605c63b869443c75986ad7997a1653).** The [hosted test](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51148542920) verified all 77,300 observations including replay. The peak live latency was 728 ms, or 869.5 ms including uncertainty. The earlier Windows and hosted failures remain in the comparison below.

The functional audit, rollout and 50-client measurements below used [5ee7486](https://github.com/codewith-raj/krikbuzz-live/commit/5ee7486) and earlier builds. The 100-client tests used the same public demo URL.

## Changes verified

| Check | Before | After |
| --- | --- | --- |
| Availability | [11bb308 snapshots](audit/baseline.json) 16.339 seconds apart showed demo stuck at 22061 without a target during RSC | Five-over demo continued independently of the T20 clock. |
| Deployment gap | Two worker changes took 8,265 and 8,248 ms between deliveries | With a 25-second outgoing timer grace period the next [rollout sample](audit/storage.txt) covered 22485–22515 with a maximum gap of 2,382 ms. |
| Sequence | Previous broadcast ended at 22061 | [PostgreSQL](audit/release-storage.txt) contained every sequence 1–23741, 23,741 annotations, 426 reports and a matching rebuilt score. |
| Fairness | Fixture-specific seeds favored a team and player | A single deterministic formula. [Full local season](audit/local.txt) ended with Rajputana Rebels and Aman Roy. Historical results remain intact. |
| Chat | Moderation disabled | Mandatory classification, abuse 422 and sixth attempt 429 with Retry-After. Only approved messages persisted and broadcast. |

## Timing

Server timestamps precede insert. Timings include commit, gateway delay, network and client scheduling, corrected using HTTPS time samples. Historical replay is checked separately. Gap means elapsed time between stored timestamps. [Method](measurement.md) · [Probe](../tests/soak.mjs).

| Evidence | Scope | Live / replay | p50 / p95 / p99 ms | Max + uncertainty ms | Max gap ms | Result |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| [cec1349](audit/load.txt) | 50 × 30 | 1500 / 15 | 127.5 / 195.5 / 398.5 | 452.5 + 70.5 | 2375 | Pass |
| [1b6e600](audit/final-load.txt) | 50 × 30 | 1500 / 15 | 119.5 / 178.5 / 207.5 | 359.5 + 66 | 2385 | Pass |
| [Rollout A](audit/soak.json) | 30m 2s, 50 clients | 37706 / 694 | 124 / 270 / 530 | 2291 + 111.5 | 8265 | Failed latency and cadence |
| [Rollout B](audit/final-soak.json) | 30m 2s, 50 clients | 37835 / 665 | 130.5 / 315.5 / 506.5 | 2319.5 + 127 | 8248 | Failed latency and cadence |
| [5ee7486 with concurrent probes](audit/release-soak.json) | 30m 2s, 50 clients | 37875 / 725 | 144 / 328.5 / 653 | 2333 + 142 | 2387 | Failed latency |
| [5ee7486 isolated](audit/isolated-soak.json) | 30m 1.9s, 50 clients | 37970 / 680 | 117.5 / 165 / 180 | 707 + 105.5 | 2388 | Pass |
| [5ee7486 independent repeat](audit/candidate-load.txt) | 50 × 30 | 1500 / 15 | 116.5 / 161.5 / 174.5 | 378.5 + 66 | 2379 | Pass |
| [70ec75c Windows](audit/soak-100-windows.json) | 30m 2s, 100 clients | 76260 / 1240 | 99 / 129.5 / 356.5 | 4104.5 + 102.5 | 2375 | Failed latency |
| [86fabb9 hosted](audit/soak-100-runner.json) | 30m 2s, 100 clients | 76171 / 1229 | 124 / 149 / 158.5 | 1087.5 + 116.5 | 2383 | Failed latency |
| [dce04f9 hosted](audit/soak-100-final.json) | 30m 2.8s, 100 clients | 76112 / 1188 | 152.5 / 179 / 189 | 728 + 141.5 | 2392 | **Pass** |

Each long test forced 20 client disconnects across four batches and recovered other socket closures automatically. The rollout tests crossed releases. Short tests checked five reconnects after the live interval.

The overlapping release run covered 772 balls, 14 fixtures and 26 innings changes. All 50 clients received the entire ordered range with zero misses or duplicates. Six balls took at least one second to reach one or more clients. Sequences 22709, 22827, 22832 and 22833 also showed elevated latency in other groups. This does not isolate the network, client or gateway. All 772 balls had commentary. The longest uninterrupted receive gap was 4,017 ms and the longest including disconnections was 9,121 ms.

The isolated run began at 17:24:13 UTC on the same alias, after the other load groups ended. All 50 peers received 23753–24525 exactly once, 38,650 observations across 14 fixtures and 25 innings transitions. The harness observed 270 closes including 20 forced disconnections, no handshake errors and no cutoff or sequence issues. All 773 deliveries had commentary. The maximum live latency including uncertainty was 812.5 ms. The maximum receive gap was 2,893 ms within an uninterrupted live socket interval and 9,752 ms including intentional disconnections. The overnight reliability of the free tier and a sub-second maximum beyond 100 clients remain unproven.

## Public behavior

- [REST and raw WSS](audit/release-contract.txt) covered 300 historical balls plus live frames, a persisted admin delivery, reauthorization after demotion, a 10-point and one-token win, approved and rejected chat, evidence and AI summaries. Synthetic QA identities, picks and authorized messages remain. No user or tournament history was reset.
- [Chrome](audit/release-browser.txt) covered two tabs, replay, keyboard, Ask, offline reload and catch-up. [UI checks](audit/release-ui.txt) covered both views. [Push](audit/release-push.txt) resolved one notification for wicket 23736 with the tab closed. Visible OS presentation remains unverified.
- Public captures at [360](audit/360.png), [390](audit/390.png), [768](audit/768.png) and [1440](audit/1440.png) pixels show the score and picks. [Reconnect recap](audit/recap.png) and [evidence](audit/evidence.png) show the replay flow.

## Hosting

- Vercel CLI reported the Singapore simulator ready 1/1 and an instance start of 16:35:46 UTC. After the release probe and before the push check, PostgreSQL recorded another 449 annotated deliveries with a maximum gap of 2,386 ms. No audit load group was connected in this interval. Other viewer counts were unknown.
- [Vercel Hobby team snapshot](audit/usage.json) at 17:27 UTC showed 43.69/360 GB-hours of function memory, 0.39/4 hours of active CPU and 18,013/1,000,000 function invocations. The function has a [300-second duration limit](https://vercel.com/docs/functions/limitations). The [daemon lifecycle](https://vercel.com/docs/daemons/managing-daemons) allows worker overlap. The simulator uses one 1 GiB instance.
- Vercel reported Neon Free as Available. [Published allowances](https://neon.com/docs/introduction/plans) include 100 CU-hours per project monthly and 1 GB of PostgreSQL storage. Remaining project compute and egress, backup coverage and independent uptime monitoring were unverified. Continuous use at 0.25 CU would consume 180 CU-hours over 30 days. This is a capacity scenario. Permanent history also consumes finite storage. Ensure adequate capacity before promising uninterrupted service.

[Recovery procedures](deployment.md) cover worker loss, rollout and backups. No paid upgrade, destructive production fault or restore was performed.
