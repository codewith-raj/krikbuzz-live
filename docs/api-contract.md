# Public API and WebSocket contract

The required path and field names are listed in the [README](../README.md#public-contract). All protected requests use the `Authorization: Bearer <token>` header. Read requests for public match data and raw WebSocket upgrades require no session.

## Request examples

The candidate also serves `GET /api/freshness` without authentication. It returns `now`, `seq`, `ageMs`, `score`, `worker`, `pending`, `generated`, `fallback`, `rejected`, `timedOut` and `unknown` for the demo. Status values are fresh, stale or unknown. Pending counts queued or leased commentary jobs. The last five counters describe up to 100 recent metric rows. Rejected attempts and timeouts can overlap with eventual AI or template success. Unknown counts rows without timeout attribution. The original health response remains unchanged.

```text
POST /api/auth/signup
{"email":"reviewer-fan@example.test","password":"<your private password>","name":"Reviewer"}

POST /api/auth/login
{"email":"reviewer-fan@example.test","password":"<your private password>"}

GET /api/matches
GET /api/matches/demo/balls?since=100
WS  /ws?matchId=demo&since=100

POST /api/matches/demo/predictions
{"innings":1,"over":2,"bucket":"6-10"}

POST /api/matches/demo/chat
{"text":"Great shot!"}

POST /api/matches/demo/ask
{"question":"Who bowled the last ball?"}

POST /api/matches/demo/simulate
{}
```

Use the `nextPrediction` target returned for the current match when submitting a pick. The example shows the payload shape. The server numbers innings and prediction overs from one. Scorecards use cricket over notation such as `2.3` for two completed overs and three legal balls. The supported runs buckets are exactly `0-5`, `6-10`, and `11+`. An exact pick earns 10 points, an adjacent bucket earns 3, and other picks earn 0.

The REST cursor is exclusive. The WebSocket sends stored deliveries after that cursor, then the `replay-complete` marker, then live deliveries in sequence order. Commentary, chat, and leaderboard events have their own types. [Realtime measurement and verification](measurement.md)

Missing or invalid authentication returns 401. A fan calling the simulation endpoint gets 403. Unknown matches return 404. Duplicate or closed predictions return 409. Rejected abusive messages return 422. Chat accepts at most five valid attempts per user and match per rolling 10-second window, then returns 429. [Contract tests](../tests/contract.ts)
