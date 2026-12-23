# Krikbuzz Live

[Open demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) · [Tournaments](https://krikbuzz-live-eight.vercel.app/) · [Verification](docs/verification.md) · [Architecture](docs/architecture.md)

Follow a simulated cricket match, predict the next over and check an answer against its source deliveries. React, TypeScript, Node.js, PostgreSQL and raw WebSockets.

**Release status · NO-GO**
The [last production run](docs/audit/dec23/production-50.json) missed the latency and cadence targets. The hosted simulator was stopped at the latest check. The current local changes still need deployment and fresh 50- and 100-client tests.

## Try Ask

- What was the score after over 2?
- Who bowled the last ball?
- What happened on the previous delivery?
- How many runs has the striker scored?

Ask pins the match, innings and sequence before calculating statistics. Select **Show balls** to inspect the evidence. [20 recorded commentary lines](docs/audit/dec23/commentary.md) · [AI evaluation](docs/ai-evaluation.md)

## Local quick start

Use Node.js 22.13+, npm and Docker. Copy `.env.example` to `.env`, generate private credentials and configure separate app and test databases. The test database name must end in `_test`.

```sh
npm ci
docker compose up -d --wait postgres
npm run migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a production build, stop the dev server and run `npm run build` followed by `npm start`. [Provider setup and operations](docs/deployment.md)

## Grading guide

| Requirement | Proof |
| --- | --- |
| M1 · Auth and roles | [Bearer and admin checks](tests/contract.ts) |
| M2 · Simulation | [Scoring tests](tests/unit.test.ts) |
| M3 · Realtime | [Replay](tests/cloud.ts) · [Timing](docs/verification.md#realtime) |
| M4 · Predictions | [Locks, points and ranking](tests/contract.ts) |
| M5 · Chat | [Moderation](tests/moderation.ts) · [Rate limits](tests/contract.ts) |
| M6 · AI | [Grounding](tests/grounding.ts) · [Commentary](tests/commentary.ts) |
| M7 · Engineering | [Commands and results](docs/verification.md) · [Browser tests](tests/browser.spec.ts) |
