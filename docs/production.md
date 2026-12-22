# Production verification · 22 December 2026

[Five-over demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) · [Tournament broadcast](https://krikbuzz-live-eight.vercel.app/) · [Tested source](https://github.com/codewith-raj/krikbuzz-live/commit/5ee74869f45f53a9a37c2810672ffda1c4678aac) · [Vercel release](https://vercel.com/ritik-rajs-projects-379ff15d/krikbuzz-live/1gkwFDP5zQrvu96Gw1CjLUATraYw)

**The required production contracts and isolated 50-client soak passed.** The same release exceeded the maximum latency threshold when multiple load groups overlapped. Measurements came from Windows, Node 22.13.1 and Chrome against the Singapore deployment. [Rubric](acceptance.md) · [Reproduction commands](deployment.md#release-acceptance-and-incident-response).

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

Each long test forced 20 client disconnects across four batches and recovered other socket closures automatically. The rollout tests crossed releases. Short tests checked five reconnects after the live interval.

The overlapping release run covered 772 balls, 14 fixtures and 26 innings changes. All 50 clients received the entire ordered range with zero misses or duplicates. Six balls took at least one second to reach one or more clients. Sequences 22709, 22827, 22832 and 22833 also showed elevated latency in other groups. This does not isolate the network, client or gateway. All 772 balls had commentary. The longest uninterrupted receive gap was 4,017 ms and the longest including disconnections was 9,121 ms.

The isolated run began at 17:24:13 UTC on the same alias, after the other load groups ended. All 50 peers received 23753–24525 exactly once, 38,650 observations across 14 fixtures and 25 innings transitions. The harness observed 270 closes including 20 forced disconnections, no handshake errors and no cutoff or sequence issues. All 773 deliveries had commentary. The maximum live latency including uncertainty was 812.5 ms. The maximum receive gap was 2,893 ms within an uninterrupted live socket interval and 9,752 ms including intentional disconnections. The overnight reliability of the free tier and a sub-second maximum at higher concurrency remain unproven.

## Public behavior

- [REST and raw WSS](audit/release-contract.txt) covered 300 historical balls plus live frames, a persisted admin delivery, reauthorization after demotion, a 10-point and one-token win, approved and rejected chat, evidence and AI summaries. Synthetic QA identities, picks and three authorized messages remain. No user or tournament history was reset.
- [Chrome](audit/release-browser.txt) covered two tabs, replay, keyboard, Ask, offline reload and catch-up. [UI checks](audit/release-ui.txt) covered both views. [Push](audit/release-push.txt) resolved one notification for wicket 23736 with the tab closed. Visible OS presentation remains unverified.
- Public captures at [360](audit/360.png), [390](audit/390.png), [768](audit/768.png) and [1440](audit/1440.png) pixels show the score and picks. [Reconnect recap](audit/recap.png) and [evidence](audit/evidence.png) show the replay flow.

## Hosting

- Vercel CLI reported the Singapore simulator ready 1/1 and an instance start of 16:35:46 UTC. After the release probe and before the push check, PostgreSQL recorded another 449 annotated deliveries with a maximum gap of 2,386 ms. No audit load group was connected in this interval. Other viewer counts were unknown.
- [Vercel Hobby team snapshot](audit/usage.json) at 17:27 UTC showed 43.69/360 GB-hours of function memory, 0.39/4 hours of active CPU and 18,013/1,000,000 function invocations. The function has a [300-second duration limit](https://vercel.com/docs/functions/limitations). The [daemon lifecycle](https://vercel.com/docs/daemons/managing-daemons) allows worker overlap. The simulator uses one 1 GiB instance.
- Vercel reported Neon Free as Available. [Published allowances](https://neon.com/docs/introduction/plans) include 100 CU-hours per project monthly and 1 GB of PostgreSQL storage. Remaining project compute and egress, backup coverage and independent uptime monitoring were unverified. Continuous use at 0.25 CU would consume 180 CU-hours over 30 days. This is a capacity scenario. Permanent history also consumes finite storage. Ensure adequate capacity before promising uninterrupted service.

[Recovery procedures](deployment.md) cover worker loss, rollout and backups. No paid upgrade, destructive production fault or restore was performed.
