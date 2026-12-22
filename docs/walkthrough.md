# 90-second walkthrough

Open [the five-over demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo) in two windows and sign in on one. Check that both scores are moving. Keep [the latest live report](production.md) open for the measurement section.

| Time | Demonstration |
|---|---|
| 0–15 s | Show the same delivery arriving on both screens. Choose a bucket for the displayed target and confirm. |
| 15–35 s | On one screen tap the signal indicator and Test reconnect. Let the second screen tick. Inspect the score delta, play the missed balls, pause on one and point to the live score below. Return to live. |
| 35–55 s | Use the current-innings question. Open Show balls and tap a supporting delivery. Ask about the weather to see the evidence limit. |
| 55–75 s | Select View ranks next to Prediction history. Show the pick's actual bucket, points and rank. Switch the visited tab offline with browser network controls and reload the scorecard. Restore connectivity. Show fan messages and reactions across two tabs. |
| 75–90 s | Show [50 clients over 30 minutes](audit/isolated-soak.json), 707 ms worst live latency, 105.5 ms uncertainty and zero missing balls. Compare with the 2,333 ms maximum under overlapping load. Explain the gateway bottleneck. |

## How does replay avoid missing a concurrent write?

[server/realtime.ts](../server/realtime.ts) inserts the peer into the room before reading H. It sends pages of 128 durable balls through H without holding a writer lock. It drops buffered duplicates, emits the cutoff and drains consecutive higher sequences. A 320 ms room scan repairs a missing publish even when there is no later event. [client/live.ts](../client/live.ts) stages catch-up until the cutoff, ignores duplicates and fills gaps through REST. A second outage before completion retries from the saved cursor. The historical timeline has its own read-only index.

## Why trust the numbers in an answer?

[server/ai.ts](../server/ai.ts) reads a fixed cycle and sequence before classification. The model selects an allowlisted intent. Clear disagreements with an explicit stat request use a checked lookup. [shared/cricket.ts](../shared/cricket.ts) and typed reducers compute names, totals, ties and evidence from stored records. The model has no SQL interface. Supporting deliveries travel with the answer, so a later delivery cannot change it. Commentary uses event-specific template choices and immutable recorded placeholders.

## What would break first at 100,000 sockets?

A likely first limit is one gateway's outbound capacity and event-loop scheduling. The 5ee7486 50-client probe measured 658 mean JSON bytes per ball with roughly 2.33 seconds between deliveries. At 100,000 viewers, 658 × 100,000 / 2.33 implies **28.2 MB/s or 226 Mb/s** of ball payload alone, before WebSocket framing, TLS, TCP/IP, additional commentary, heartbeats and chat. This is arithmetic extrapolation. The target test group had 50 clients.

Distribute rooms across gateways, split hot rooms across several nodes, tune connection limits and measure per-peer memory and event-loop delay. A full 256 KiB queue per viewer would consume about 24 GiB, so enforce aggregate memory limits too. Shed slow sockets to cursor recovery. Jitter reconnects and coalesce identical replay reads behind bounded immutable caches. Use a dedicated fenced writer per match at scale, retaining the database due-time guard on takeover. Keep Redis transient and Postgres authoritative. Batch leaderboard refreshes, shard high-volume chat and separately budget moderation and Ask quotas. Generate commentary once per delivery regardless of audience. Load-test reconnect storms and infrastructure failure before making any capacity commitment.
