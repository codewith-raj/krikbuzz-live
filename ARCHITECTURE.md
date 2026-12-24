# Krikbuzz Live architecture

React and TypeScript render the match centre. Express serves the JSON API and raw WebSockets. PostgreSQL is the source of truth for scores, deliveries, accounts, and tournament state. [Implementation details](docs/architecture.md) · [API contract](docs/api-contract.md)

```mermaid
flowchart LR
    Browser["React browser client"] <-->|"HTTPS and raw WebSocket"| Gateway["Express gateway"]
    Gateway <-->|"Snapshots, replay, predictions, chat"| DB[("PostgreSQL")]
    Demo["Five-over demo timer"] --> Writer["Transactional match writer"]
    Schedule["BPL and RSC clock"] --> Writer
    Writer -->|"Delivery, score, settlement, jobs, outbox"| DB
    DB -->|"Committed outbox events"| Gateway
    DB <-->|"Lease jobs and store annotations"| Worker["AI and push worker"]
    Gateway -->|"Grounded Ask and chat moderation"| Models["Gemini, Groq, local inference"]
    Worker --> Models
    Worker --> Push["Web Push"]
```

The hosted gateway tails PostgreSQL. The optional two-instance setup uses Redis for fan-out and PostgreSQL for replay. The resident worker drives the demo and tournament clocks without incoming traffic. On the current Vercel Hobby deployment, the daemon is stopped. An active demo socket can trigger overdue deliveries through the gateway fallback. [Current production state](README.md#production-websocket-tests)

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

[Base schema](migrations/001.sql) · [Tournament tables](migrations/010.sql) · [Prediction keys](migrations/013.sql) · [Rewards and AI metrics](migrations/014.sql)

## Design trade-offs

| Decision | Benefit and cost |
| --- | --- |
| PostgreSQL commit before fan-out | The same transaction persists the ball, score, settlement, and outbox event. Replay stays available after a restart. Row locks serialize competing writers, and commit time contributes to delivery latency. |
| Snapshot, then replay by cursor | Clients can recover exact missed sequences from durable history. Reconnect bursts increase database reads, so replay is paged and a slow socket can be disconnected. |
| Independent demo and tournament clocks | The stable demo stream survives tournament switches. Both clocks need a continuously running worker for delivery without viewers. |
| AI outside the score transaction | A slow model cannot hold up the committed score. Commentary may arrive later or use a template. Ask pins a delivery sequence, calculates statistics from stored facts, and includes evidence. |
| Offline cache for public match data | A previously visited scorecard can load offline. Authenticated data stays uncached, and time-sensitive actions are disabled offline. |

[Recovery and failure tests](docs/architecture.md#failure-tests) · [Deployment runbook](docs/deployment.md) · [Measured results](README.md#production-websocket-tests)
