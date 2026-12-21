# 90-second walkthrough

Start the production build, open the same match in two windows and sign into a fan account on one. Keep [the raw local run](proof/load.txt) ready. These steps work with local stat lookup. Identify it as such when no model is configured.

| Time | Demonstration |
|---|---|
| 0–15 s | Show the same delivery arriving on both screens. Choose a bucket for the displayed target and confirm. |
| 15–35 s | On one screen tap the signal indicator and Test reconnect. Let the second screen tick. Inspect the score delta, play the missed balls, pause on one and point to the live score below. Return to live. |
| 35–55 s | Use the current-innings question. Open Show balls and tap a supporting delivery. Ask about the weather to see the evidence limit. |
| 55–75 s | Open the leaderboard. Show the pick's actual bucket, points and rank. Switch the visited tab offline with browser network controls and reload the scorecard. Restore connectivity. With a provider configured you can also show rejected abuse and approved chat. |
| 75–90 s | Show the local 50 × 30 run, zero misses, 68 ms worst latency, then explain why a six-figure audience needs multiple gateways. |

## How does replay avoid missing a concurrent write?

[server/realtime.ts](../server/realtime.ts) inserts the peer into the room before reading H. It sends pages of 128 durable balls through H without holding a writer lock. It drops buffered duplicates, emits the cutoff and drains consecutive higher sequences. A 320 ms room scan repairs a missing publish even when there is no later event. [client/live.ts](../client/live.ts) stages catch-up until the cutoff, ignores duplicates and fills gaps through REST. A second outage before completion retries from the saved cursor. The historical timeline has its own read-only index.

## Why trust the numbers in an answer?

[server/ai.ts](../server/ai.ts) reads a fixed cycle and sequence before classification. The model selects an allowlisted intent. [shared/cricket.ts](../shared/cricket.ts) and typed reducers compute names, totals, ties and evidence from stored records. The model has no SQL interface. Supporting deliveries travel with the answer, so a later delivery cannot change it. Commentary uses event-specific template choices and immutable recorded placeholders.

## What would break first at 100,000 sockets?

A likely first limit is one gateway's outbound capacity and event-loop scheduling. The measured mean was 566 JSON bytes per ball with 2.285 seconds between writes. At 100,000 viewers that implies **about 24.8 MB/s or 198 Mb/s** of ball payload alone, before WebSocket framing, TLS, TCP/IP, additional commentary, heartbeats and chat. This is arithmetic extrapolation. The verified audience was 50.

Distribute rooms across gateways, split hot rooms across several nodes, tune connection limits and measure per-peer memory and event-loop delay. A full 256 KiB queue per viewer would consume about 24 GiB, so enforce aggregate memory limits too. Shed slow sockets to cursor recovery. Jitter reconnects and coalesce identical replay reads behind bounded immutable caches. Use a dedicated fenced writer per match at scale, retaining the database due-time guard on takeover. Keep Redis transient and Postgres authoritative. Batch leaderboard refreshes, shard high-volume chat and separately budget moderation and Ask quotas. Generate commentary once per delivery regardless of audience. Load-test reconnect storms and infrastructure failure before making any capacity commitment.
