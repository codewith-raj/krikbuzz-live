# Krikbuzz Live · Hackathon acceptance report

**NO-GO on 23 December 2026.** The [current matrix and command output](verification.md) supersede the historical results below. The latest public six-minute run exceeded both timing limits.

[Try the demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) · [Latest proof](production.md) · [AI cases](ai-evaluation.md) · [Prior public contracts](#public-contract) · [Prior matrix](#evaluation-matrix)

## Release decision for d499be5

**Verified on 22 December 2026 UTC.** [Final deployment checks](audit/grounding-deployed.txt) · [50-client artifact](audit/grounding-50-deployed.json) · [Implementation](https://github.com/codewith-raj/krikbuzz-live/commit/abdca5957af9f358bddcceabb37f6f640bdc4303) · [Local checks](audit/grounding-checks.txt) · [Production checks](audit/grounding-production.txt) · [Read-only database snapshot](audit/grounding-db.json)

The application code, tests, migrations and dependencies are identical to abdca59. The final release adjusted the Vercel build filter after a documentation push triggered a rebuild. The table distinguishes the current release from historical results. Latest production verification used public reads, guest Ask, unauthenticated access checks and controlled WebSocket clients. No public message, new production account, administrative ball or real prediction was created for this audit. Full authenticated production acceptance remains open.

| Requirement | Current evidence | Status |
| --- | --- | --- |
| M1 · Identity | Isolated signup, login, validation, role checks and signed Google fixtures. Production rejected guest access to protected operations. | Pass locally. Authenticated production flow previously tested. |
| M2 · Cricket engine | 15 unit tests, 60 BPL games, RSC finals, slot recovery, clock races and standings reset. Production returned 300 consecutive demo records. | Pass in tested scope |
| M3 · Delivery | [Latest realtime evidence](production.md) plus isolated overlap, slow inference, outage, replay and 100-client fan-out checks. | Pass. 50 clients, 431 ms maximum, 548 ms with allowance, no sequence errors. |
| M4 · Predictions | 10/3/0 scoring, concurrent submissions, extras locking, duplicate settlement, cycle boundaries and bonus isolation passed. All three live rankings agreed with independent database sums. | Pass locally and for public reads. Live write flow previously tested. |
| M5 · Chat | Isolated two-tab broadcast, account and room quota, 422, 429, no rejected persistence, closed failure path and multilingual rule suite. Live history 200 and guest send 401. | Pass locally. Approved public message and rejection on this release unverified. |
| M6 · AI | 500/500 twice. All 13 live probes matched independently retrieved records. Vercel logs showed Gemini handling Ask. Qwen generated validated lines. | Pass for tested questions and coverage. Hosted backup not forced live. |
| M7 · Engineering and UX | Lint, type checking, Vite build, cloud bundle and 14 Playwright tests passed. Chrome checked both production views at 320, 390, 768 and 1440 px with reduced motion, focus and keyboard checks. | Pass for tested devices. Current human screen-reader retest unverified. |
| G1 · Scaling | Two isolated Node instances with real Redis, client switch, worker restart and exactly one settlement. | Pass locally. Production uses PostgreSQL fan-out. |
| G2 · Summaries | Eight retained production AI reports each included three highlights. | Pass |
| Bonus · Offline | Public two-tab reconnect, offline reload, disabled stale picks and live catch-up. | Pass |
| Bonus · Voice | Editable transcript and denied permission tests. Owner confirmed real microphone transcription and answer on the same application build before the deployment filter change. | Pass on owner’s device |
| Bonus · Wicket push | Browser push network delivered a wicket with the match tab closed in isolation. Chrome resolved showNotification. | Pass in Chromium. OS display and current public push not independently verified. |

### Before and after

| Defect | Before | Current evidence |
| --- | --- | --- |
| World Cup incorrectly answered from the demo | Ajay Varma at sequence 32612 | Refused at 33322 with no evidence |
| Absent batter replaced | Virat Kohli became Aarav Patil | Explicit roster lookup failure at 33322 with no evidence |
| Last over wickets ignored | Returned only runs and an event strip | Direct count of one wicket in over one at 33322, confirmed from six records |
| Optional categories inflated official ranks | Six exact picks could add 60 points | The same six picks yield 10 official points, 50 XP and six tokens |
| Commentary recovery difficult to inspect | No per-line latency and coverage history | Attempt-fenced canonical writes and a coverage view across all rooms |

The two live question samples refer to different deliveries. Compare the scope and kind of answer, not the score. [Side-by-side transcripts](audit/grounding-production.txt) · [Recovery tests](../tests/commentary.ts)

<details>
<summary><strong>Earlier release evidence, including the original full public contract run</strong></summary>

## Production test

[GitHub Actions run 51148542920](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51148542920) · [Tested source dce04f9](https://github.com/codewith-raj/krikbuzz-live/commit/dce04f9797605c63b869443c75986ad7997a1653) · [Raw JSON](audit/soak-100-final.json) · [Measurement method](measurement.md)

The GitHub-hosted runner connected 100 raw WebSocket clients to the public demo on 22 December 2026 at 19:25 UTC. The run lasted 30 minutes and 2.804 seconds.

| Requirement | Observed | Verdict |
| --- | --- | --- |
| 100 clients for at least 30 minutes | 100 clients, 14 fixtures, 25 innings changes | Pass |
| Every client receives every ball exactly once in order | 773 each, sequences 26,878–27,650. Zero missing, duplicate or ordering errors | Pass |
| Maximum live latency below 1 second | 728 ms measured, 869.5 ms including clock uncertainty | Pass |
| Persist a delivery at least every 3 seconds | Longest stored interval 2.392 s | Pass |
| Recover missed deliveries | 20 forced disconnects. All clients caught up | Pass |
| Asynchronous commentary | All 773 balls had annotations at the final read | Pass |

<details>
<summary><strong>Inspect latency, reconnects and the counting method</strong></summary>

| Median | p95 | p99 | Peak | Timing allowance |
| --- | --- | --- | --- | --- |
| 152.5 ms | 179 ms | 189 ms | 728 ms | 141.5 ms |

The 77,300 observations consist of 76,112 live frames and 1,188 replay frames. All live frames were below one second. Catch-up frames count toward delivery integrity. Their time offline is excluded from live latency. The longest continuous receive gap was 2.913 seconds. Including disconnects, it was 10.271 seconds.

In the [evidence file](audit/soak-100-final.json), inspect **summary** for totals, **stats** for each client, **deliveries** for each sequence, **clocks** for timing estimates and **drops** for connection changes. The [test code](../tests/soak.mjs) compares the received sequences with persisted REST history.

</details>

<details>
<summary><strong>See earlier failures and what changed</strong></summary>

The [Windows run](audit/soak-100-windows.json) peaked at 4,104.5 ms. The [first hosted run](audit/soak-100-runner.json) had one late live frame at 1,087.5 ms. Both preserved sequence integrity. The gateway now reserves a database connection for live reads, shares overlapping replay queries and sends a control ping after a live burst. The successful hosted run establishes the result for that network and release. The final build was not retested on the original Windows network at 100 clients.

[Complete comparison](production.md#timing) · [Run the workflow](../.github/workflows/production-soak.yml)

</details>

## Submission checks

The [earlier local run](audit/submission-local.txt) passed lint, type checking, 13 unit tests, contract and cloud integration tests, tournament scheduling, a full season, both production builds and 13 browser tests. The cloud test exercised 100 simultaneous replays while the general database pool was busy. The bonus checks below retain their original verification scope.

## Public contract

The functional transcript below was recorded on [5ee7486](https://github.com/codewith-raj/krikbuzz-live/commit/5ee7486). The [operator probe](../tests/live.ts) used the public alias and independent raw WebSocket client. The [release transcript](audit/release-contract.txt) shows the observed response statuses. Paths below use `/api/matches/demo` as the room prefix.

| Rubric | Required operation | Result on release |
| --- | --- | --- |
| M3 | GET /api/health | Pass. 200 and exact status object. |
| M1 | POST /api/auth/signup | Pass. Bearer token and id, name, role only. Role injection yielded fan, duplicate 409, malformed input 400. |
| M1 | POST /api/auth/login | Pass. Wrong password 401, correct credentials returned the same user. |
| M2 | GET /api/matches | Pass. Demo sequence 22520 matched the last snapshot ball, with active prediction target. RSC remained available. |
| M3 | GET /balls?since=22220 | Pass. 300 or more consecutive records beginning at 22221. Negative cursor 400 and unknown room 404. |
| M3 | WSS /ws?matchId=demo&since=22220 | Pass for protocol and handoff. Replay-complete followed by live updates. 311 contiguous ball frames over the contract run. Timing scored separately. |
| M4 | POST /predictions | Pass. Guest 401, three required fields accepted, duplicate 409. The deployed pick used 6-10. All bucket pairings checked locally. |
| M4 | GET /leaderboard | Pass. Received the live settlement event and matched rank 1 and 10 points to a settled pick and 1 token in the private profile. |
| M5 | POST /chat | Pass. Guest 401, approved 200, four abusive sends 422 and sixth valid attempt 429 with retry hint. Only the approved message was visible in GET history and the socket. |
| M6 | POST /ask | Pass. Score 5/1 at 22525 matched PostgreSQL. Evidence IDs matched returned records. Refused unsupported capacity, fabricated score and instruction override. |
| M1 | POST /simulate | Pass. Guest 401, fan 403. Operator 200 created a stored ball seen on WSS. The same bearer received 403 after demotion. Only the independent demo permits this intervention. |

## Evaluation matrix

| Category | Local verification | Deployed verification and limits |
| --- | --- | --- |
| M1 · Identity · 10 | Normalization, unique email, password hashing, malformed and expired tokens, bad credentials and privilege checks. [Routes](../server/routes.ts) | Pass for signup, login and roles. Expiry exercised with a signed expired token locally. A full 12-hour wait and new Google OAuth enrollment were outside this release test. |
| M2 · Scoring · 12 | [Unit suite](../tests/unit.test.ts) covers 9/1 from eight events, extras, free hits, rotation, target, ties, five-over and T20 limits. [Scheduler](../tests/scheduler.ts) races eight due ticks and rebuilds a later demo cycle. [Season](../tests/season.ts) completes 60 BPL fixtures. | Pass for observed cadence on the corrected release and continuity across deployment. [PostgreSQL](audit/storage.txt) confirms a gapless log and reconstruction. BPL and RSC complete-season rollovers verified on the local clock. No production reset. |
| M3 · Realtime · 20 | Concurrent insert at cutoff, lost publish, stale cursor handling, overlapping transactions, empty outbox, missed deadline and two-process failover. Send budget, heartbeat and buffer limits reviewed. | Pass for [100 clients over 30 minutes](audit/soak-100-final.json) on dce04f9. Peak including uncertainty was 869.5 ms. [Prior failures](production.md) are retained. No deliberate production backpressure or outage injection. |
| M4 · Predictions · 15 | Nine award combinations, edges 5/6/10/11, concurrent picks, first-ball race including illegal delivery, repeated settlement, partial and void overs, private wallet and atomic token credit. | Pass. A live exact pick earned 10 and one token, an earlier adjacent pick earned 3 and zero tokens. No historical settlement mismatch in the read-only check. |
| M5 · Chat · 10 | [Rolling quota](../server/routes.ts), per-room separation, AI unavailable, Hindi and English abuse, reaction deduplication. [Two-tab rejection and text rendering](audit/chat-ui.txt) tested with a local classifier fixture. | Pass for tested messages and quota. A real model approved the benign post. Obvious abuse takes the rule path. No claim of perfect classification in every language. |
| M6 · AI · 18 | Live local Qwen model, provider HTTP double, slow inference, pinned history, retry and budget checks. 125/125 lines with the double. [Ask renderer](../server/ai.ts) only computes from typed records. | Pass on exercised paths. The model selected templates or intent. Numeric answers reconciled to stored records. All 773 deliveries in the isolated release run had annotations. Interactive and background work share model CPU. |
| Engineering and UX · 15 | Lint, strict type check, 13 unit tests, contract, scheduler, Redis, cloud, season, provider, push, 13 Playwright tests, Vite production build and cloud bundle. | [Public browser](audit/release-browser.txt) and [UI checks](audit/release-ui.txt) passed. Loading, empty tables, network error, retry, keyboard, modal focus, reduced motion, offline and replay recovery exercised. The user confirmed spoken score announcements and the scorecard dialog. |
| G1 · Two instances | Pass. Two processes, separate ports, real loopback Redis pub/sub, switch, restart, six observed intervals 2,258–2,368 ms, one settlement. | Production uses the PostgreSQL outbox with one resident simulator. Redis failover was exercised only in isolation. |
| G2 · Summary | Pass. Generated report, pinned evidence, fallback and retry. | Pass. AI summary for cycle 196 innings 1 returned three highlights, 53/2 after five overs. |
| Bonus · Offline | Pass. IndexedDB cursor, cached scorecard, disabled picks, online catch-up. | Pass. Live production-built PWA reloaded offline and caught up from 19/3 to 19/5. |
| Bonus · Voice | Pass for editable transcript and permission denial through a browser double. | The user confirmed real microphone transcription and answer on the production demo during this audit. No microphone recording or independent replay. |
| Bonus · Wicket push | Pass. Browser network and synthetic fixture checks. | [Live push](audit/release-push.txt) confirmed one successful background showNotification for 23736 with the tab closed and unsubscribe. OS banner visibility unverified. |

## Security and reliability boundaries

- JWT verification restricts the algorithm, issuer, expiration and subject, then reloads the user. Session storage is [script-readable](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#storage-apis). The PWA only caches approved shell assets and skips Authorization requests. Keep browser-origin script access restricted.
- Parameterized query review included signup, search, prediction settlement, quota and chat. Variable table names are server-selected from two constant choices. React text rendering was checked with literal markup. No destructive or adversarial production exploitation was performed.
- [Production dependency audit](audit/dependencies.json) found zero known advisories at audit time. Five distinct private environment values were checked against project and built files with zero matches. The targeted Git history pattern check found no matching private key, OAuth secret, selected API token or Neon credential patterns. This is limited detection. An OAuth secret previously shared outside the repository should be rotated by its owner and [kept outside application code](https://developers.google.com/identity/protocols/oauth2/resources/best-practices).
- [Architecture](architecture.md) explains locks and recovery. [Deployment](deployment.md) lists commands, failure procedures and operator-only actions. [Walkthrough](walkthrough.md) covers replay, AI evidence and capacity. The demo deliberately retains the later BPL branding and roster. Its direct URL opens the five-over match. The root URL preserves the tournament broadcast. Historical scores from the earlier curated simulation have not been rewritten.

</details>
