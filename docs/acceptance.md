# Krikbuzz Live acceptance checklist

Release [5ee7486](https://github.com/codewith-raj/krikbuzz-live/commit/5ee74869f45f53a9a37c2810672ffda1c4678aac) on [production](https://krikbuzz-live-eight.vercel.app/?matchId=demo), 22 December 2026. The rubric weights below identify evaluation areas. No judge's score is inferred.

**Decision** — The required deployed functional contracts and the isolated 50-client timing gate passed. The same deployment failed the one-second maximum under overlapping load. The result supports the specified 50-client demo, with a documented capacity risk. [Detailed results](production.md) include both failures and successful checks. The separate [local log](audit/local.txt) uses isolated PostgreSQL schemas, not production fixtures.

## Public contract

The [operator probe](../tests/live.ts) used the public alias and independent raw WebSocket client. The [release transcript](audit/release-contract.txt) shows the observed response statuses. Paths below use `/api/matches/demo` as the room prefix.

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
| M3 · Realtime · 20 | Concurrent insert at cutoff, lost publish, stale cursor handling, overlapping transactions, empty outbox, missed deadline and two-process failover. Send budget, heartbeat and buffer limits reviewed. | Pass for 50 clients over 30m 1.9s. Zero misses, duplicates or ordering issues. Worst latency plus uncertainty was 812.5 ms. Failed with overlapping groups. [Live measures](production.md). No deliberate production backpressure or outage injection. |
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
