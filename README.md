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

The production checks after deployment of `6710142` passed API health and the new Ask queries. Both WebSocket load tests ended on unexpected disconnects, and the demo sequence stalled during the no-viewer check. The public URL is available, with unattended simulation and production realtime reliability still unresolved. [Verification evidence and command output](docs/verification.md)

| Requirement | Evidence |
| --- | --- |
| M1 · Auth and roles | [Signup, bearer tokens, and admin restrictions](tests/contract.ts) |
| M2 · Simulation | [Cricket calculations](tests/unit.test.ts) |
| M3 · Realtime | [Replay and reconnection tests](tests/cloud.ts) |
| M4 · Predictions | [Locking, settlement, and ranking](tests/contract.ts) |
| M5 · Fan chat | [Moderation](tests/moderation.ts) · [Rate limits](tests/contract.ts) |
| M6 · AI | [Grounded answers](tests/grounding.ts) · [Commentary](tests/commentary.ts) |
| M7 · Engineering | [Browser coverage](tests/browser.spec.ts) · [Acceptance report](docs/acceptance.md) |
