# Delivery, tournament and recovery design

The diagram describes the intended deployment. Check [candidate verification](release-2026-12-26.md) before relying on worker availability. The website can respond while the simulator is stopped.

The simulator locks the match row and checks its due time. A single PostgreSQL statement batches the ball, projection, cycle changes, prediction locks, job rows, alerts and outbox record. Settlement runs in the same transaction when picks are pending. A 450 ms idle transaction timeout releases locks if a process stalls between statements. Active queries can take longer. Test gateway and database round trips in the intended region before release.

The worker prioritizes fresh commentary and recovers overdue jobs in batches of up to 24. It skips active leases and labels recovered templates. A serverless timer previously stalled while holding the publication lock. Recovery now runs in the resident worker. Ask reads only through the captured sequence. An over checkpoint ends on its sixth legal ball, even if later extras preserve the same legal-ball count.

The public match ID is a storage and replay namespace. A cycle is a game inside it. Innings, overs and display labels repeat, while sequence numbers are unique and increasing within a match ID.

```text
                      Vercel daemon, Singapore
5-over demo timer  ──► lock matches[demo]    ─┐
IST tournament plan ─► lock broadcast         │
                       └─► lock bpl then rsc ─┼─► Neon transaction
admin POST /simulate ─► same demo write path ─┘   ├─ balls, score, due, cycles
                                                   ├─ picks, points, tokens
                                                   ├─ results, archives, jobs, alerts
                                                   └─ outbox, visible after COMMIT
                                                        │
              ┌── score history and replay ◄────────────┤
browser ◄──► HTTP and WSS gateway ◄── tail / Redis ─────┘
              └── Gemini → Groq → private Qwen queue
```

## Two independent clocks

- [Demo timer](../server/game.ts) runs with no HTTP traffic. Either clock may perform the one-time split under the broadcast lock. Thereafter the demo loop uses its own timer, state and transaction. Each tick locks the demo row, rechecks the stored due time, derives the next delivery and advances the deadline by 2,250 ms. The interval includes event-loop and database scheduling. The timer does not backdate balls after outages.
- The next delivery after an innings boundary carries the new innings. After the chase, reset to a fresh five-over exhibition with the next pair of BPL squads and a higher cycle. The exhibition flag survives both innings and score reconstruction. Results here cannot change T20 standings.
- [Tournament plan](../server/scheduler.ts) locks the singleton clock and both tournament rows in a fixed order. [Tournament operations](tournaments.md) describes the six daily slots, persisted pause/resume cursor, daily budget, bounded catch-up, playoffs and both restarts. The legacy plan key `demo` maps to storage ID `bpl`. Use `schedule.matchId` for the tournament socket.
- [Migration 012](../migrations/012.sql) tags the source of each historical BPL result. The split retains the old demo log and cursor, carries the in-progress BPL cycle when present, moves outstanding current picks and initializes an independent BPL stream. Older BPL results continue to resolve through their original storage key. The release cutover occurred between BPL fixtures.
- SIGTERM stops tournament, AI and cleanup loops. The old daemon keeps its demo timer for 25 seconds with embedded inference or one second with an external model. Two overlapping writers serialize on the same due check. A cloud gateway with a viewer can advance an overdue demo after 120 ms or rescue a new exhibition stream with a zero deadline after a one-second grace period. Losing the last resident worker interrupts unattended play. The AI subprocess restarts independently.

## Write and replay invariants

1. The writer locks a match before reading its state. Sequence allocation, score, delivery, prediction locks and settlement, jobs, push alerts and outbox commit together. The database key is `(match_id,seq)`. Aborted transactions do not advance the cursor.
2. The same row lock serializes submissions against a first delivery, including a wide. A unique key covers room, cycle, innings, over, user and question. The default question is runs. Only locked rows can settle. Points and generated tokens are read from those rows. Repeated settlement cannot award twice. A started partial over uses its actual runs, while unstarted picks are void.
3. [Outbox insert](../server/db.ts) takes a transaction advisory lock before allocating its serial ID. Otherwise an early ID could commit after a gateway advanced past it. Keep other work after this lock short. An overly busy shared fence would require sharding at higher traffic.
4. [Realtime](../server/realtime.ts) registers a peer before reading its cutoff. It pages persisted balls strictly after the supplied cursor, queues concurrent frames by sequence, emits replay-complete and drains contiguous frames above the cutoff. Duplicates at or below the cursor are ignored. A single per-room repair scan recovers a missed tail. Heartbeats, a 512-entry buffer limit and a 256 KiB write budget bound slow peers. Disconnected clients recover by cursor.
5. Cloud gateways tail the outbox. The two-process self-hosted mode uses Redis pub/sub with source IDs, followed by durable PostgreSQL reconciliation. Redis is never required for historical replay. [Client state](../client/live.ts) stages recovery until the cutoff matches and stores the public board and cursor together. A long-stale cached cursor can use a fresh tournament snapshot instead of replaying the full archive.
6. The [feed transport](../shared/feed.ts) renews the socket before the [Vercel function deadline](https://vercel.com/docs/functions/websockets). It staggers renewals across clients, starting just after a delivery at 225–260 seconds or 15 seconds later for quiet rooms. The existing socket remains authoritative until the replacement confirms the same replay cutoff. A failed handshake, changed cursor or six-second timeout keeps the old feed active and schedules another attempt. An actual disconnect uses normal replay from the saved cursor. Third-party raw clients must manage their own renewal or reconnection.

## AI, safety and failure behavior

The writer enqueues a unique commentary job per delivery. [Workers](../server/jobs.ts) lease jobs and perform inference outside the match transaction. The [line validator](../server/ball-line.ts) accepts one short line using only the recorded players and vocabulary for that outcome. A failed check, timeout or provider error selects the existing template. The worker attaches the result to the original sequence and publishes it once. Summaries link up to three highlights to delivery IDs. The [provider router](../server/providers.ts) and [local adapter](../server/inference.ts) share the same validation path. Hosted tasks have separate daily budgets. Local fallback shares finite CPU and model slots.

[Ask](../server/ai.ts) pins the cycle and sequence before inference. The latest stored post-delivery batting order determines strike. Boundary leaders count off-bat runs. Economy compares runs conceded per legal ball before rounding to two decimal places per over. Ties retain all leaders. The answer includes the IDs of the deliveries used as evidence.

[Chat](../server/routes.ts) verifies the JWT and reloads the account. Invalid input fails before a quota reservation. A transaction advisory lock protects each account/room window across replicas. Valid rejected attempts consume quota. Only approved messages enter the message table and outbox together. Obvious abuse returns 422 even without the model. Ambiguous or unavailable classification fails closed. The browser renders text through React and keeps the bearer token in session storage. This leaves residual exposure to malicious scripts running in the origin. Protected API responses are excluded from the service-worker cache.

## Official scoring and operational evidence

[Migration 014](../migrations/014.sql) keeps all prediction rows. The prediction_rewards view separates settled runs points and optional XP. The profile retains legacy combined totals for older clients and supplies split values to the new interface. The public leaderboard sums only settled runs by room across cycles, omitting accounts explicitly marked is_qa. The backfill requires both the test name and the QA harness’s UUID email in the reserved example.invalid domain. Legitimate names alone never determine visibility.

A job lease includes an attempt counter. A completing worker verifies ownership inside the transaction. Its conditional update, telemetry, outbox event and job deletion succeed together. The partial unannotated index supports repair. The coverage view includes old deliveries. Provider attribution starts with this migration and cannot be inferred for older lines. [Detailed grounding and failure rules](ai-grounding.md)

The service worker installs the essential manifest, icons, fonts, code and root document first. Stadium and team art populate the cache when requested. A first offline visit cannot fetch unseen artwork. Authenticated responses stay outside that cache. The browser restores the last public score and reconciles from its saved cursor.

[Design for larger audiences](interview-walkthrough.md) · [Tests and measured limits](production.md)

## Failure tests

[Contract tests](../tests/contract.ts) inject a concurrent write at the replay cutoff, omit a final publish, race picks and delay AI. [Cloud tests](../tests/cloud.ts) start with an empty outbox, block a publisher across a second transaction and recover an overdue timer. [Redis tests](../tests/dual.ts) move clients between processes and restart a writer. [Scheduler tests](../tests/scheduler.ts) advance a virtual clock through seasons. [Production measurements](production.md) use real elapsed time.
