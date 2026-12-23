# Krikbuzz Live

Krikbuzz Live is a simulated cricket platform with ball-by-ball scores, next-over predictions, fan chat, and match answers grounded in recorded deliveries.

**[Open the live application](https://krikbuzz-live-eight.vercel.app/)** · [60-second walkthrough](#60-second-walkthrough)

![Krikbuzz Live match centre showing the demo score, current over, and next-over prediction options](docs/audit/1440.png)

## 60-second walkthrough

| Time | What to try |
| --- | --- |
| 0–15 seconds | Open the [demo match](https://krikbuzz-live-eight.vercel.app/?matchId=demo). Check the score, batting side, and current over. |
| 15–30 seconds | Select **Full scorecard** to inspect the batting and bowling figures, then close it. |
| 30–45 seconds | Select **Match AI** on desktop or **Ask** on mobile. Ask “Who bowled the last ball?” |
| 45–60 seconds | Select **Show balls** and open the supporting delivery to verify the bowler against the match record. |

## Key features

- **Live match centre** with batting and bowling scorecards, compact commentary, and reconnect replay.
- **Two tournaments** with Bharat Premier League as the featured competition and Rising Star Cup filling breaks. Browse fixtures, standings, and season results.
- **Predictions and fan chat** with next-over locking, a points leaderboard, account roles, moderation, and rate limits.
- **Ask the Match** answers questions such as “Who bowled the last ball?” and “What was the score after over 2?” Open **Show balls** to inspect the supporting deliveries.
- **Match access on mobile** with an offline scorecard, voice input on supported browsers, and opt-in wicket notifications.

## Architecture

The frontend uses React and TypeScript. Node.js and Express serve the REST API and raw WebSockets. PostgreSQL stores deliveries, predictions, and chat. On reconnect, clients request the deliveries after their last recorded sequence. A separate worker generates commentary after delivery records are saved. If generation fails, a template supplies the line. [Architecture](docs/architecture.md) · [Commentary samples](docs/audit/dec23/commentary.md)

## Run locally

Use Node.js 22.13+, npm, and Docker. Copy `.env.example` to `.env`, set private credentials, and configure separate application and test databases. The test database name must end in `_test`.

```sh
npm ci
docker compose up -d --wait postgres
npm run migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a production build, stop the development server, then run `npm run build` and `npm start`. [Deployment and provider setup](docs/deployment.md)

## Verification

The local suite passed 15 unit tests, 22 browser tests, and 500 AI evaluation cases. Simultaneous local runs peaked at 75 ms for 50 clients and 92 ms for 100 clients.

### Production WebSocket tests

On December 23, 2026, both 30-ball tests passed against the live demo after the gateway change in `82183de`. The gateway now allows three heartbeat intervals before closing a socket that has stopped replying. [GitHub Actions run and raw logs](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51426761714)

| Concurrent clients | Live deliveries received | p95 latency | Peak latency | Peak with clock allowance | Longest interval between balls |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 50 | 1,500 / 1,500 | 155.5 ms | 228.5 ms | 342 ms | 2,394 ms |
| 100 | 3,000 / 3,000 | 153.5 ms | 439.5 ms | 546 ms | 2,462 ms |

Both tests recorded zero missing, duplicate, or out-of-order deliveries and zero unexpected disconnects. In each run, five deliberately disconnected clients replayed three deliveries apiece and resumed live play. These are short runs on the production demo. [Measurement method](docs/measurement.md)

**Unattended simulation remains unavailable.** Vercel reported zero ready simulator instances after the team exhausted its Hobby daemon CPU allowance. After the load tests closed their sockets, the demo stayed at sequence 38,741 for an 18-second probe. Connected viewers can still receive deliveries through the gateway's fallback. Vercel replenishes the allowance at the start of the next month in UTC. [Vercel daemon limits](https://vercel.com/docs/daemons/limits) · [Earlier production audit](docs/verification.md)

| Requirement | Evidence |
| --- | --- |
| M1 · Auth and roles | [Signup, bearer tokens, and admin restrictions](tests/contract.ts) |
| M2 · Simulation | [Cricket calculations](tests/unit.test.ts) |
| M3 · Realtime | [Replay and reconnection tests](tests/cloud.ts) |
| M4 · Predictions | [Locking, settlement, and ranking](tests/contract.ts) |
| M5 · Fan chat | [Moderation](tests/moderation.ts) · [Rate limits](tests/contract.ts) |
| M6 · AI | [Grounded answers](tests/grounding.ts) · [Commentary](tests/commentary.ts) |
| M7 · Engineering | [Browser coverage](tests/browser.spec.ts) · [Acceptance report](docs/acceptance.md) |
