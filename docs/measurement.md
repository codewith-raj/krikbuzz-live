# Reading the realtime proof

## Reproduce the resident checks

Use Node 22.13.1, the locked dependencies and a disposable `TEST_DATABASE_URL` ending in `_test`. Each run creates and drops its own schema. Use the same host for PostgreSQL, clients and gateway on loopback. The short test assumes zero offset on that host. The sustained test samples the database clock through /api/time and includes its measured uncertainty. All commands below target an ephemeral local port. Do not run probes alongside the quiet interval.

```sh
node --import tsx tests/resident-audit.ts handover
node --import tsx tests/resident-audit.ts quiet
export INFERENCE_PORT=18091 EVAL_DIRECTORY=.local/fixes/final
mkdir -p "$EVAL_DIRECTORY"
# In a separate terminal use the checksum-verified model from Dockerfile.simulator
# llama-server -m .local/qwen.gguf --host 127.0.0.1 --port 18091 -t 3 -tb 3 -c 4096 -np 2 --no-webui --log-disable
node --import tsx tests/resident-audit.ts load
npm run test:provider
npm run test:ai:live
```

The harness launches the actual daemon and cloud gateway. The quiet check disables inference and counts all gateway upgrades in an isolated schema. A public HTTP probe has no global viewer telemetry. A pass there still requires independent evidence of zero viewers and no gateway writes. The crash test records its outage separately and waits for a replacement process to commit before draining its predecessor.

Load mode uses an extra observation socket, sequential 30-ball probes and two concurrent 15-minute groups. It checks all annotation frames in the audited interval against PostgreSQL and a fresh REST read. The last ball has no next-ball comparison. Trace timings measure enrichment separately from score latency. Count AI, templates, pending and unattributed lines over all eligible deliveries. The latest 100 completed metrics can cover a different range. Keep secret-bearing configuration and raw browser traces out of the evidence directory.

## Short probes

Run `npm run test:realtime -- --base-url http://localhost:3000 --clients 50 --balls 30` against a running server. No credentials are needed. A normal run takes roughly 80 seconds. The client records raw frame length and local receive time before parsing each frame. The server timestamp is Unix milliseconds captured after the row lock and before the insert. The measurement includes the write, commit, outbox delay, delivery and client scheduling.

The common live interval begins after every replay-complete marker and a fresh REST high-water reading. The command compares each ordered live sequence to the exclusive REST range, enforces worst latency and cadence, prints per-client misses and disconnects up to five clients for three deliveries. Reconnected clients must match the durable range through their individual cutoff and cross into live delivery. A deterministic contract case commits between the high-water read and replay. Another commits a final record without publishing to exercise room reconciliation.

Loopback shares a clock. For an external URL, eight HTTP time probes before and after measurement estimate server minus client time using the midpoint of the fastest round trip. Half that round trip plus 1 ms bounds the sample under nonnegative transit time. The client uses the larger bound and adds the difference between offset estimates for drift. It fails if worst observed latency plus uncertainty reaches 1,000 ms or if times are implausibly negative. A failed uncertainty check is inconclusive for one-way timing. Independent clock jumps or replicas with different clocks invalidate this estimate. Synchronize hosts and rerun close to the deployment before drawing conclusions. See the [public measurements](production.md) for the deployment history, failures and raw per-client data. The [loopback log](proof/load.txt) is a separate local baseline.

## Thirty-minute probe

The current probe and browser share [connection renewal](../shared/feed.ts). Each simulated user receives one ordered stream at a time. A brief second connection checks the cursor before a handover. The probe records every renewal, rejects any replacement that sees an overlapping delivery or a mismatched cutoff and fails on any unexpected loss of the active socket. A successful renewal does not reset the live timing window or classify frames as replay. Older results predate this check.

Use `npm run test:soak -- http://localhost:3000 test-results/soak.json 100` after creating the output directory. Run the short test separately. The client count selects 10–100 clients and defaults to 50. Append `--quarter` for a 15-minute run with disruptions in minutes 3 and 11. All peers subscribe to demo. The wall-clock interval begins once all have finished replay. At minutes 3, 11, 19 and 27, five peers disconnect for 7.2 seconds and rejoin using their own last received sequence. Other socket closures retry after 300 ms. Each client checks every sequence and replay cutoff. A final REST read validates contiguous IDs and persisted timestamps. A failed threshold exits nonzero after writing the results.

The report gives maxima per sequence and per peer, plus forced and unexpected closes. It samples server time eight times every five minutes and uses the lowest round-trip uncertainty from each burst. Receipt times use the closest sample. The conservative upper estimate adds the largest half-round-trip allowance plus the range of measured clock offsets. The test counts all live frames including slow ones. It excludes catch-up frames marked by the replay boundary. Estimated one-way latency cannot isolate gateway queueing, the network and client scheduling.
