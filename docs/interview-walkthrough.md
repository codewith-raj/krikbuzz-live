# Krikbuzz Live in a technical interview

[Open demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) · [Acceptance matrix](acceptance.md) · [Design](architecture.md) · [Production measurements](production.md)

## A three-minute demonstration

1. Open the demo in two tabs. The score should advance while the second tab is idle. Explain that a daemon owns the clock and that the demo has a separate room from the BPL and RSC scheduler.
2. Disconnect one tab for ten seconds. The cached score is still readable and stale picks are disabled. Reconnect and show the catch-up. Compare delivery IDs, since an extra can repeat an over label.
3. Ask **How many wickets fell in the last completed over?** Expand the evidence. Ask for the World Cup leader and explain why the server refuses. The two answers demonstrate scope validation and a reproducible snapshot.
4. Open predictions. Explain the official runs ranges and the five optional challenges. Only settled runs points affect the public fan ranking. An exact bonus answer adds XP and a token.
5. Open the [production proof](production.md) and compare a client’s sequence range with the REST history. Show the clock uncertainty alongside latency.

## Questions to expect

**What if two workers think a delivery is due?** PostgreSQL serializes writers on the match row. The winner checks the persisted deadline and commits the ball, score, picks, rewards, jobs and outbox together. A second writer observes a new deadline. Sequence numbers increase within a room across innings, fixtures and seasons. A separate schedule lock protects tournament handovers and the six-start IST cap.

**How does replay avoid losing the ball that arrives during history loading?** The gateway registers the subscriber before reading a high-water mark. It sends history through that cutoff, signals replay completion and drains buffered live frames in sequence. The browser renews short-lived connections with overlap. A replacement must catch up before the old socket retires. A disconnect falls back to replay from the last contiguous sequence. This gives idempotent application delivery over a network that can repeat frames.

**How do predictions survive retries?** A submission and first delivery compete for the same row lock. A composite unique key prevents duplicate picks. Settlement only transitions locked rows once. An exact official result earns ten points, an adjacent bucket earns three and other results earn zero. A partial started over settles on its actual deliveries. Unstarted offers are void. Supplying the cycle protects a client from a stale offer with reused innings and over numbers.

**Why keep deterministic planning when a model is available?** A plausible label can still name the wrong scope. The [evaluation](ai-evaluation.md) shows how often Qwen disagreed. The model receives no authority to select a different match or compute arithmetic. A provider outage keeps factual lookup available. Chat fails closed because unchecked content would be public. Commentary uses an outcome-specific fallback.

**What happens when the database is unavailable?** There is no new authoritative score. Keep the last cached snapshot marked stale and retry. After recovery, use persisted cursors and due times. Check stalled sequences, scheduler state and queue age before restarting a worker. A database outage can violate the cadence objective.

## A path to 100,000 connected fans

This is capacity planning. The largest measured production test used 100 fans.

- At roughly 600 bytes per ball and one event every 2.3 seconds, 100,000 sockets would need about 26 MB/s of payload for balls alone. Include TLS, heartbeats, commentary, chat, replay bursts and uneven regional demand in the actual budget.
- Keep one logical match writer. Partition the transactional outbox by room, publish each event once per regional gateway group and serialize once per room. Redis distributes notifications. Durable history and cursor repair remain in PostgreSQL.
- Autoscale gateway replicas by active connections, event-loop delay, outbound bytes and queue pressure. Bound each socket queue. Disconnect slow consumers with resumable cursors. Stagger planned renewals. Collapse shared catch-up pages and isolate replay capacity from live reads.
- Keep settlement authoritative on the writer. Benchmark a hot over near lock time. If necessary, partition picks by room and over, use set-based settlement and asynchronously refresh ranking projections. Keep strict picking deadlines on the write path.
- Load-test at increasing tiers with distributed runners. Measure per-region maximum and p99 latency, retry storms, outbox lag, database lock waits, failover gaps and bandwidth cost. Add headroom for loss of a gateway group before advertising capacity.
