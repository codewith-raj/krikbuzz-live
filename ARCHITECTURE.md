# Krikbuzz Live architecture

The submission targets the [existing Vercel project](vercel.json) in Singapore. Vercel hosts the web build, gateway and configured simulator daemon. The project uses its existing Neon Marketplace database.

React and TypeScript render the match centre. Express serves the JSON API and raw WebSockets. PostgreSQL is the source of truth for scores, deliveries, accounts, and tournament state. [Implementation details](docs/architecture.md) · [API contract](docs/api-contract.md)

```mermaid
flowchart LR
    Browser["React browser client"] <-->|"HTTPS and raw WebSocket"| Gateway["Vercel Function · Express gateway"]
    Gateway <-->|"Snapshots, replay, predictions, chat"| DB[("Neon PostgreSQL")]
    Resident["Vercel daemon · simulator"] --> Demo["Independent demo clock"]
    Resident --> Schedule["BPL and RSC clock"]
    Resident --> Worker
    Demo --> Writer["Row lock and due check"]
    Schedule --> Writer
    Gateway -.->|"Cloud rescue for overdue demo with viewers"| Writer
    Gateway -.->|"Recovery after a committed rescue tick"| Worker
    Writer -->|"Delivery, score, settlement, jobs, outbox"| DB
    DB -->|"Committed outbox events"| Gateway
    Demo -->|"Commit delivery and ownership together"| DB
    Gateway -->|"Read-only freshness aggregates"| DB
    DB <-->|"Lease jobs and store annotations"| Worker["AI and push worker"]
    Gateway -->|"Grounded Ask and chat moderation"| Models["Gemini, Groq, local inference"]
    Worker --> Models
    Worker --> Push["Web Push"]
```

The cloud gateway tails the outbox while it has viewers. The separate local scaling tests use Redis. Replay always reads the durable log. The standalone consumer removes published entries, so keep these topologies on separate databases. A [previous hosting incident](README.md#production-websocket-tests) exhausted the daemon allowance while HTTP health stayed green.

## Ownership and recovery

- [Standalone startup](server/app.ts) runs the HTTP server, sockets, both clocks and normally the job loops. [Cloud startup](server/cloud.ts) serves the gateway. Pair it with [one resident simulator](server/daemon.ts). The separate jobs-only command cannot drive a match.
- A fresh database needs a one-time split of the old shared stream. Either clock can initiate it under the broadcast lock. Later demo ticks lock only the match row for scheduling. Each writer checks the saved deadline after acquiring the lock. A late tick records one delivery at the actual time and schedules the next 2,250 ms later.
- A short publication fence orders outbox IDs across commits. The transaction includes score, jobs, pick locks, settlement and events. If the writer disappears after commit, the outbox and reconciliation reads can repair the stream. Cloud readers retain their own cursors. The client commits a staged replay at the cutoff and drops duplicate IDs. A new fixture clears the live answer and recap while keeping the room cursor. Pinned evidence uses the original delivery and public match number. Early annotations are bounded by room and sequence, and an AI line wins over late fallbacks.
- [Freshness](server/freshness.ts) distinguishes a resident commit from a rescue by an active gateway. An open socket cannot establish worker health. The countdown is an estimate in the demo because future extras and early finishes can move the deadline. The server locks picks on the first delivery.
- During a worker outage, the gateway checks demo deadlines separately from tournament updates. A first connection can claim a pending line. Only the winner of a rescue tick starts batch recovery after publishing the committed delivery. It checks the resident heartbeat, uses existing job leases for fresh lines and summaries, and backfills older commentary with labelled templates. A gateway crash leaves pending work in PostgreSQL. The gateway never writes the resident heartbeat or sends push notifications.
- The optional chase estimate uses 256 trials in a browser worker only while the chart is open. Its random stream is separate from scoring. Closing the view or changing the snapshot terminates the worker. Result exports keep the selected completed fixture while play continues.

## Resident and inference boundaries

The resident starts the demo before probing inference. Its timer sleeps to the saved deadline with bounded retry jitter. A row lock serializes the due check against PostgreSQL time. The resident updates its commit heartbeat with the delivery in the same transaction. A separate three-second process heartbeat can remain fresh during a scoring fault. A gateway rescue records its own producer and leaves both heartbeats alone. Standalone Redis consumers reserve outbox rows for five seconds and release the database lock before publishing. Replay and sequence checks cover duplicate or lost ball publications.

The delivery description is **Instant**. A leased job sends the original teams, legal-ball position, extras, score and chase context to private Qwen on loopback. Constrained decoding generates a short sentence. An independent validator restricts player order, outcome and numbers. It forbids added shot or score claims. On a failure, remaining time and independent daily allowances control Gemini and Groq failover. Routine balls leave one of the two per-process burst slots for high-value events. The shared daily cap remains authoritative. A missed deadline produces a labelled **Template**. Legacy lines with no recorded attribution remain **Saved**.

Catch-up jobs for tournament balls older than 30 seconds are marked at enqueue. A separate bounded pass fills them without provider calls. Each innings first saves a computed report with delivery IDs. A verified model choice can upgrade that row. This is selection among grounded report leads, distinct from generative ball commentary. The reported score never depends on either model path.

## Data model

| Data | Key and purpose |
| --- | --- |
| `matches` | `id` identifies a stream such as `demo`, `bpl`, or `rsc`. Stores the score projection, next due time, and last sequence. |
| `cycles` and `balls` | A fixture instance is keyed by `(match_id, cycle)`. A delivery is keyed by `(match_id, seq)` and belongs to a cycle. The room sequence continues across innings and fixtures. |
| `users` | UUID, unique email, password hash or Google subject, and role. Bearer-token requests are checked against the stored account. |
| `predictions` | Unique by match, cycle, innings, over, user, and question. Stores the pick, outcome, and settled points. The `prediction_rewards` view separates official runs points from bonus XP. |
| `messages` and `fan_reactions` | Approved room messages and one reaction per user and target. Only accepted messages enter the outbox. |
| `broadcast`, `bpl_slots`, and `season_archive` | Persist tournament scheduling, handover timing, and archived season records. |
| `outbox`, `jobs`, and `commentary_metrics` | Committed events for fan-out, leased commentary and summary work, and per-delivery annotation metrics. Stored balls remain available after outbox expiry. |
| `subscriptions` and `alerts` | Opt-in Web Push subscriptions and queued wicket alerts. |
| `resident_process`, `balls.producer`, `commentary_metrics.attempts` | [017](migrations/017.sql) separates process life, writer attribution and sanitized provider counters. It adds a catch-up flag to jobs and short publication reservations to the outbox. Historical attribution can remain unknown. |
| `demo_heartbeat` and `commentary_metrics.timed_out` | [Migration 015](migrations/015.sql) adds a singleton timestamp and nullable per-line timeout evidence. Older rows have unknown timeout status. |

[Base schema](migrations/001.sql) · [Tournament tables](migrations/010.sql) · [Prediction keys](migrations/013.sql) · [Rewards and AI metrics](migrations/014.sql)

## Design trade-offs

**At 100,000 fans** the first limits to investigate would be per-socket buffers, repeated JSON encoding, replay reads during mass reconnects, and contention on the publication fence. Partition gateways by room and region, encode each event once, bound slow-client queues and stagger reconnects. Share immutable replay pages through the captured cutoff and retain PostgreSQL as the ordering authority. Measure outbox lag, queue depth and tail latency before partitioning the publication fence. Splitting that fence requires matching per-partition cursors. This is a scaling proposal. The [local tests](docs/release-2026-12-26.md) used overlapping groups of 50 and 100.

| Decision | Benefit and cost |
| --- | --- |
| PostgreSQL commit before fan-out | The same transaction persists the ball, score, settlement, and outbox event. Replay stays available after a restart. Row locks serialize competing writers, and commit time contributes to delivery latency. |
| Snapshot, then replay by cursor | Clients can recover exact missed sequences from durable history. Reconnect bursts increase database reads, so replay is paged and a slow socket can be disconnected. |
| Independent demo and tournament clocks | The stable demo stream survives tournament switches. Both clocks need a continuously running worker for delivery without viewers. |
| AI outside the score transaction | A slow model cannot hold up the committed score. Commentary may arrive later or use a template. Ask pins a delivery sequence, calculates statistics from stored facts, and includes evidence. |
| Offline cache for public match data | A previously visited scorecard can load offline. Authenticated data stays uncached, and time-sensitive actions are disabled offline. |

[Recovery and failure tests](docs/architecture.md#failure-tests) · [Deployment runbook](docs/deployment.md) · [Measured results](README.md#production-websocket-tests)
