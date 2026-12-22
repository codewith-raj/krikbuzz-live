# Tournament operations

Krikbuzz runs two simulated T20 competitions on one broadcast. [Scheduler](../server/scheduler.ts) · [PostgreSQL migration](../migrations/010.sql) · [RSC roster and bracket](../shared/rsc.ts) · [Standings and archives](../server/tournaments.ts)

## Clock

The defaults in `server/scheduler.ts` apply at first activation. PostgreSQL saves them with the clock. This keeps different worker versions on the same timetable across deployments. Changing an existing timetable requires a coordinated migration at a day boundary. Never delete the clock to change settings.

| Setting | Default | Meaning |
| --- | --- | --- |
| cap | 6 | BPL starts per broadcast day |
| offsetMinutes | 330 | IST, fixed UTC offset in minutes. Daylight saving transitions are unsupported |
| resetMinute | 0 | Local reset minute measured from midnight |
| bplMs | 1,800,000 | 30 minutes of broadcast time |
| gapMs | 3,600,000 | Minimum time after BPL before another BPL start |
| rscMs | 3,000,000 | 50 minutes of playing time, excluding BPL interruptions |

The interval is 86,400,000 ms divided by the cap. Configuration validation rejects fractional millisecond slots or insufficient cooldown. Local day is the floor of (UTC milliseconds + (offsetMinutes − resetMinute) × 60,000) / 86,400,000. BPL starts at local reset plus slot number times interval. Defaults give midnight, 04:00, 08:00, noon, 16:00 and 20:00 IST, with 210 minutes of RSC between starts including overnight.

## State transitions

1. A fresh database starts at local reset and replays through the current instant. For a legacy installation, count today's first deliveries, respect the last completion plus cooldown and skip elapsed slots. A running legacy game finishes first. An already finished final goes straight to the archive. An old day with six or more starts gets no more BPL. The first partial day may have fewer than six starts. No pre-migration scores are changed.
2. The daemon, server and request recovery paths share the singleton `broadcast` row. A due writer locks that row, checks the deadline again and locks both rooms in a fixed order. Only the active plan can emit a delivery. A unique `bpl_slots(day,slot)` and unique cycle prevent double starts.
3. Store the private delivery stream, its cursor, start timestamp and playing duration. For N deliveries, deadline i is start + floor(i × duration / (N − 1)), indexed from zero. The final ball ends the match at the scheduled end even for a short chase. The response exposes only delivered balls.
4. The next event is the earlier of the next delivery and next BPL start. On equality BPL takes priority. Move the pending RSC plan origin forward by the BPL duration, keep its score and cursor, start BPL and advance the next BPL timestamp by one interval. On BPL completion return to that RSC plan or open the first regional fixture. A regional result starts its successor at the same timestamp.
5. Persist deliveries, prediction settlements, jobs, results and the next timer in one transaction. Recovery batches overdue balls by match and checkpoints long backlogs. Recovered deliveries keep their original timestamps. Queue commentary for every delivery. Skip stale live events and push alerts older than a minute. Reconciliation and cursor replay use the full stored history.
6. Archive the winner and batting and bowling leaders after a final. The new season has zero completed fixtures. Its first fixture is displayed as Match 1. Database cycle and sequence numbers keep increasing. A BPL final does not change the next reserved start. Manual resets and forced deliveries are rejected while the clock owns the room.

## Rising Star Cup

The provided 28 states and eight union territories form six groups of six. Each team has five group games. A win earns four points and a tie or no-result earns two. No-results contribute no NRR totals. Normal simulations play to completion. Rank by points, aggregate net run rate and roster order. Group winners take seeds 1–6 and runners-up take 7–12. Higher seed advances on a knockout tie.

| Matches | Stage |
| --- | --- |
| 1–90 | Single round robin within each group |
| 91–94 | 5 vs 12, 6 vs 11, 7 vs 10, 8 vs 9 |
| 95–98 | Seeds 1–4 against winners of 94, 93, 92, 91 respectively |
| 99–100 | Winners of 95 and 98, then 96 and 97 |
| 101 | Final |

The roster supplies teams, grounds, mascots and colours. Stable generated XIs have a captain, keeper and five uncapped players per team. Code shields identify regional teams. The archive identifies the leading scorer and wicket taker as BPL draft qualifiers. No BPL player is replaced automatically.

## API and recovery

Use `GET /api/matches?active=1` for the tournament feed. Omit the filter to include the exhibition and both tournaments. Use `schedule.matchId` or the snapshot ID for HTTP and WebSocket requests. Retain independent cursors. The internal BPL key `demo` in schedule.active, news and archives predates the split. It maps to the `bpl` score stream. The separate `demo` stream continues through all tournament changes. `GET /api/schedule` returns the current server time, switch time and next BPL start in Unix milliseconds. `GET /api/tournaments` returns both sets of group tables, results, playoff slots, player totals and the five most recent archives. The full fixture list is derived from the shared round-robin and bracket functions.

The browser holds the visible match during the next snapshot request. It checks the server again on a switch, visibility change, reconnection and at least once per minute while active. The schedule has no idle interval. Network outages, suspended hosting, exhausted quotas and database failures can still delay updates. Monitor the daemon, storage growth and the last delivered timestamp. Full delivery history grows continuously. Back up PostgreSQL and plan capacity before the provider limit. After activation use scheduler-aware builds for rollback.

## Edge-case checklist

Run `npm run test:scheduler`, `npm run test:season`, then `npm run build` and `npm run test:e2e` with an isolated test database.

- [x] Six starts per full IST day, including the overnight cooldown and a new start at midnight
- [x] Multiple simultaneous ticks at a slot boundary produce one fixture
- [x] Fifteen seconds before BPL, start RSC and resume the same innings after BPL
- [x] Ten-day delayed recovery, both knockout paths and two RSC season rollovers
- [x] BPL final in slot five, zeroed standings, new season opening in slot six
- [x] Completed legacy BPL final archived without exceeding the existing day's cap
- [x] Web server restart, automatic browser handoff in both directions and mobile and desktop navigation
- [x] Invalid cooldown rejected, fixed-offset reset tested, 90 unique group pairings and four pre-quarterfinal seed pairs
