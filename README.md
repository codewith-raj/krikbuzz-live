# Krikbuzz Live

**[Try the five-over demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo)** · [BPL and Rising Star Cup](https://krikbuzz-live-eight.vercel.app/) · [60-second walkthrough](#60-second-walkthrough)

Follow a simulated cricket match, predict the next over and check an AI answer against the exact deliveries behind it. The demo runs at an accelerated pace. The tournament homepage follows two T20 competitions.

> **Live status** — Check [score and worker freshness](https://krikbuzz-live-eight.vercel.app/api/freshness) before reviewing. Vercel stopped the resident simulator after its Hobby CPU allowance ran out. During an outage, connected viewers can trigger scoring and commentary recovery. Scores can stop again when everyone leaves.

![Local demo with live score, commentary, and next-over prediction countdown](docs/audit/dec26/final1440.png)

## 60-second walkthrough

| Time | What to try |
| --- | --- |
| 0–15 seconds | Open the [demo match](https://krikbuzz-live-eight.vercel.app/?matchId=demo). Check the score, batting side, and current over. |
| 15–30 seconds | Select **Full scorecard** to inspect the batting and bowling figures, then close it. |
| 30–45 seconds | Select **Match AI** on desktop or **Ask** on mobile. Ask “Who bowled the last ball?” |
| 45–60 seconds | Select **Show balls** and open the supporting delivery to verify the bowler against the match record. |

**Optional signed-in path** — Create a fan account, choose a runs range and confirm. Watch the pick lock on the target over’s first delivery and settle in prediction history. Exact picks earn 10 official points, adjacent ranges earn 3 and other ranges earn 0. Bonus questions earn separate XP.

For a longer review, follow the [90-second recording script](docs/recording.md). Open **Connection → Connection details & timing** to distinguish a connected socket from a fresh score.

## Key features

- **Live match centre** with batting and bowling scorecards, compact commentary, and reconnect replay.
- **Two tournaments** with Bharat Premier League as the featured competition and Rising Star Cup filling breaks. Browse fixtures, standings, and season results.
- **Predictions and fan chat** with next-over locking, a points leaderboard, account roles, moderation, and rate limits.
- **Ask the Match** answers questions such as “Who bowled the last ball?” and “What was the score after over 2?” Open **Show balls** to inspect the supporting deliveries.
- **Match access on mobile** with an offline scorecard, voice input on supported browsers, and opt-in wicket notifications.

## Architecture

The frontend uses React and TypeScript. Node.js and Express serve the REST API and raw WebSockets. PostgreSQL stores deliveries, predictions, and chat. On reconnect, clients request deliveries after their last recorded sequence. The AI worker writes commentary after the delivery is saved and falls back to a match template if generation fails. [Architecture diagram, data model, and trade-offs](ARCHITECTURE.md) · [AI usage log](docs/ai-usage.md)

## Run locally

Use Node.js 22.13+, npm, and Docker. Copy the [environment template](.env.example) to `.env`. Set a unique database password and JWT secret. Replace `REPLACE` in both database URLs with your URL-encoded password. The test database must be separate and its name must end in `_test`.

```sh
npm ci
docker compose up -d --wait postgres
npm run migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a production build, stop the development server, then run `npm run build` and `npm start`. [Deployment and provider setup](docs/deployment.md)

### Reviewer logins

| Role | How to sign in | What to test |
| --- | --- | --- |
| Public viewer | Open the live demo. No account is required. | Scores, scorecard, replay, and Ask the Match |
| Fan | Select **Sign in → Create an account** and choose an email and password. The form also works on localhost. | Predictions, history, chat, and profile |
| Local admin | In your local `.env`, set `ADMIN_EMAIL=reviewer-admin@example.test` and choose a private `ADMIN_PASSWORD` of at least 12 characters and at most 72 bytes. Run `npm run seed`, then use those values on localhost. Remove the two seed values from `.env` after seeding. | Admin-only `POST /api/matches/demo/simulate` |

The contract suite provisions disposable fan and admin accounts in an isolated schema and verifies both roles. A reviewer who needs a pre-created hosted account should receive its individual credentials privately. [Authentication tests](tests/contract.ts)

## Public contract

Protected requests use `Authorization: Bearer <token>`. In the paths below, `demo` is the public match ID and can replace `:id`. [Request examples and scoring](docs/api-contract.md)

| Method | Path | Contract |
| --- | --- | --- |
| GET | `/api/health` | `{"status":"ok"}` |
| GET | `/api/freshness` | Demo sequence, score age, worker status and recent commentary counts |
| POST | `/api/auth/signup` and `/api/auth/login` | Return `{token,user}` |
| GET | `/api/matches` | Includes active `demo`, cursor, and next prediction target |
| GET | `/api/matches/:id/balls?since=<seq>` | Returns `{balls}` strictly after the cursor |
| WS | `/ws?matchId=<id>&since=<seq>` | Raw JSON, one `type:"ball"` frame per sequence, replay before live |
| POST | `/api/matches/:id/predictions` | Bearer auth, `{innings,over,bucket}` |
| GET | `/api/matches/:id/leaderboard` | Ranked prediction results |
| POST | `/api/matches/:id/chat` | Bearer auth, `{text}`, abuse returns HTTP 422 |
| POST | `/api/matches/:id/ask` | `{question}` in, `{answer,...}` out |
| POST | `/api/matches/:id/simulate` | Admin only. Advances the demo by one delivery |

## Verification

The [local verification report](docs/release-2026-12-26.md) includes the baseline, failures, fixes and reruns. The candidate passed 16 unit tests, 23 Chrome tests and 500 grounded AI cases. With no viewers or requests for five minutes, the demo recorded 131 new balls. The longest gap was 2.337 seconds.

| Concurrent local group | Duration | Live frames | Replayed | p95 | Maximum |
| ---: | ---: | ---: | ---: | ---: | ---: |
| [50 clients](docs/audit/dec26/recheck25-50.json) | 15 min | 19,715 | 35 | 67.5 ms | 105.5 ms |
| [100 clients](docs/audit/dec26/recheck25-100.json) | 15 min | 39,465 | 35 | 69 ms | 114.5 ms |

These groups ran together on localhost with a failing AI provider. Both recovered every delivery in order. The first attempt exceeded one second during lock contention. See the [failure analysis](docs/release-2026-12-26.md#delivery-measurements) and [reproduction steps](docs/measurement.md).

| Feature status | Evidence |
| --- | --- |
| Scorecard, public API, and live WebSockets | Passed isolated Chrome, contract, replay and load tests. |
| Fan and admin roles, prediction settlement, and moderation | Passed [isolated contracts](docs/audit/dec26/checks.txt). |
| AI grounding and commentary | Verified against stored deliveries and local benchmark fixtures. [AI usage and results](docs/ai-usage.md) |
| Offline scorecard and voice Ask | Verified in browser tests. Physical microphone support depends on the browser and device. [Browser tests](tests/browser.spec.ts) |
| Wicket push and Redis | Controlled push handler and two-instance failover passed. Real notifications remain unverified on this revision. |
| Unattended production simulation | Blocked pending an authorized worker and a fresh viewerless test. [Runbook](docs/deployment.md) |

### Production WebSocket tests

Historical evidence for `82183de`. For the candidate, use the local report above.

On December 23, 2026, both 30-ball tests passed against the live demo after the gateway change in `82183de`. The gateway now allows three heartbeat intervals before closing a socket that has stopped replying. [GitHub Actions run and raw logs](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51426761714)

| Concurrent clients | Live deliveries received | p95 latency | Peak latency | Peak with clock allowance | Longest interval between balls |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 50 | 1,500 / 1,500 | 155.5 ms | 228.5 ms | 342 ms | 2,394 ms |
| 100 | 3,000 / 3,000 | 153.5 ms | 439.5 ms | 546 ms | 2,462 ms |

Both tests recorded zero missing, duplicate, or out-of-order deliveries and zero unexpected disconnects. In each run, five deliberately disconnected clients replayed three deliveries apiece and resumed live play. These are short runs on the production demo. [Measurement method](docs/measurement.md)

**Earlier hosting incident** — Vercel reported zero ready simulator instances after the team exhausted its Hobby daemon CPU allowance. After the load tests closed their sockets, the demo stayed at sequence 38,741 for an 18-second probe. Connected viewers could still receive deliveries through the gateway fallback. [Earlier production audit](docs/verification.md)

| Requirement | Evidence |
| --- | --- |
| M1 · Auth and roles | [Signup, bearer tokens, and admin restrictions](tests/contract.ts) |
| M2 · Simulation | [Cricket calculations](tests/unit.test.ts) |
| M3 · Realtime | [Replay and reconnection tests](tests/cloud.ts) |
| M4 · Predictions | [Locking, settlement, and ranking](tests/contract.ts) |
| M5 · Fan chat | [Moderation](tests/moderation.ts) · [Rate limits](tests/contract.ts) |
| M6 · AI | [Grounded answers](tests/grounding.ts) · [Commentary](tests/commentary.ts) |
| M7 · Engineering | [Browser coverage](tests/browser.spec.ts) · [Candidate evidence](docs/release-2026-12-26.md) |
