# Krikbuzz Live

**[Try the five-over demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo)** · [BPL and Rising Star Cup](https://krikbuzz-live-eight.vercel.app/) · [60-second walkthrough](#60-second-walkthrough)

Follow a simulated cricket match, predict the next over and check an AI answer against the exact deliveries behind it. The demo runs at an accelerated pace. The tournament homepage follows two T20 competitions.

> **Historical production results · 26 December 2026 · c0783db**
>
> The [50- and 100-client tests](#production-websocket-tests) passed together for 15 minutes. The highest measured live latency was **625 ms**, with zero missing, duplicate or out-of-order deliveries.
>
> **Submission remains blocked.** The score stayed unchanged during the five-minute unattended check, and every commentary line in the sustained run used a template. [Final acceptance report](docs/acceptance.md) · [Check live freshness](https://krikbuzz-live-eight.vercel.app/api/freshness)

**[Local release candidate](docs/production-fixes.md)** · The isolated worker scored 133 new deliveries in five minutes with zero sockets. Qwen generated 603/603 validated lines across three rooms. Concurrent 50- and 100-client runs peaked at 118.5 ms on loopback. The public deployment still needs resident capacity and target verification.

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

**Recruiter deployment** · [Krikbuzz Live](https://krikbuzz-live-eight.vercel.app/) uses one Vercel project for the frontend, REST API, WebSockets and configured simulator daemon. PostgreSQL is provided by the existing Neon integration through Vercel Marketplace. Check [worker freshness](https://krikbuzz-live-eight.vercel.app/api/freshness) separately from [API availability](https://krikbuzz-live-eight.vercel.app/api/health).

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

Run `npm run test:fixes` against a disposable test database for the upgrade, handover, report and grounding checks. For the full release sequence, including the no-viewer gate and overlapping client tests, see [measurement](docs/measurement.md).

### Production WebSocket tests

On 26 December 2026, GitHub Actions tested the [production demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) at [`c0783db`](https://github.com/codewith-raj/krikbuzz-live/commit/c0783db4bdc312f2155594f5c0ee40b7dbcb50d7). The two 30-ball checks ran separately. The two 15-minute groups ran **at the same time**.

| Clients | Test | Live frames | Replayed¹ | p95 | Peak | Peak with clock allowance |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 50 | [30 balls](docs/audit/dec26/production/raw-50.txt) | 1,500 | 15 | 184 ms | 246 ms | 360.5 ms |
| 100 | [30 balls](docs/audit/dec26/production/raw-100.txt) | 3,000 | 15 | 177.5 ms | 303.5 ms | 415.5 ms |
| 50 | [15 minutes](docs/audit/dec26/production/soak-50.json) | 18,965 | 35 | 173 ms | 625 ms | 734.5 ms |
| 100 | [15 minutes](docs/audit/dec26/production/soak-100.json) | 37,870 | 30 | 172.5 ms | 325 ms | 438 ms |

¹ The short tests checked replay after timing. The sustained tests counted replay during the run. Only live frames contribute to latency.

The [sustained run](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51958100967) verified **56,900 client deliveries**, including 65 replayed frames. Both groups crossed seven fixtures with zero sequence errors or unexpected disconnects. The longest interval between stored balls was **2.442 seconds** during that run.

#### Remaining limitations

- **Unattended scoring failed.** The [short-test workflow](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51958064154) is red because the separate five-minute clock check recorded zero new balls. Both load steps passed. Vercel stopped the worker after the Hobby daemon CPU quota ran out. A viewer can restart scoring while connected.
- **AI coverage was partial.** All 380 distinct balls in the sustained run had saved template commentary. Across the [wider 463-ball sample](docs/audit/dec26/production/commentary.json), nine lines came from AI and 454 from templates. The sample does not establish why each fallback occurred.

[Final acceptance report](docs/acceptance.md) · [Measurement method](docs/measurement.md) · [Worker recovery](docs/deployment.md) · [Earlier local tests](docs/release-2026-12-26.md)

### Assignment evidence

The [local test log](docs/audit/dec26/production/local.txt) covers 16 unit tests, 23 browser tests and 500 deterministic AI cases with inference disabled. The [acceptance matrix](docs/acceptance.md#acceptance-matrix) separates local checks from deployed results.

| Requirement | Evidence |
| --- | --- |
| M1 · Auth and roles | [Signup, bearer tokens, and admin restrictions](tests/contract.ts) |
| M2 · Simulation | [Cricket calculations](tests/unit.test.ts) |
| M3 · Realtime | [Replay and reconnection tests](tests/cloud.ts) |
| M4 · Predictions | [Locking, settlement, and ranking](tests/contract.ts) |
| M5 · Fan chat | [Moderation](tests/moderation.ts) · [Rate limits](tests/contract.ts) |
| M6 · AI | [Grounded answers](tests/grounding.ts) · [Commentary](tests/commentary.ts) |
| M7 · Engineering | [Browser coverage](tests/browser.spec.ts) · [Test output](docs/audit/dec26/production/local.txt) |
