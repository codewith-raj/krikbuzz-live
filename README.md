# Krikbuzz Live

Follow live cricket, predict the next over and check AI answers against the deliveries behind them.

**[Open the live demo](https://krikbuzz-live-eight.vercel.app/?matchId=demo)** · [Watch BPL & Rising Star Cup](https://krikbuzz-live-eight.vercel.app/) · [90-second walkthrough](docs/walkthrough.md) · [Acceptance report](docs/acceptance.md) · [Local setup](#local-quick-start)

## Hackathon proof

| ID | What to check | Evidence |
| --- | --- | --- |
| M1 | Sign-up, login and role checks | [Local contracts](docs/audit/grounding-checks.txt) · [Earlier live checks](docs/audit/release-contract.txt) |
| M2 | Scoring, extras and innings changes | [Scoring tests](tests/unit.test.ts) · [Run log](docs/audit/grounding-checks.txt) |
| M3 | Live delivery and reconnects | [Latest 50](docs/audit/grounding-50-deployed.json) · [Earlier 100](docs/audit/soak-renewal-100.json) |
| M4 | Prediction locks, settlement and rewards | [Contract tests](tests/contract.ts) · [Results](docs/audit/grounding-checks.txt) |
| M5 | Moderation and chat limits | [Two-tab check](docs/audit/chat-ui.txt) · [Earlier live checks](docs/audit/release-contract.txt) |
| M6 | Ask evidence and nonblocking commentary | [500 cases](docs/ai-evaluation.md) · [Line validation](server/ball-line.ts) |
| M7 | Engineering and accessible UI | [Browser checks](docs/audit/grounding-deployed.txt) · [Acceptance report](docs/acceptance.md) |

## Latest production check · 50 WebSocket clients

**All 7,750 expected deliveries arrived in order.** On [d499be5](https://github.com/codewith-raj/krikbuzz-live/commit/d499be5ff572a091212a366a20f122d77304a518), each client received 155 deliveries across four fixtures and five innings changes in six minutes. Zero missing, duplicate or out-of-order deliveries. Peak live latency was **431 ms**, or **548 ms** including clock uncertainty. Five deliberate disconnects recovered 15 replayed deliveries. No unexpected disconnects occurred.

[Successful workflow](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51200872970) · [Raw JSON](docs/audit/grounding-50-deployed.json) · [Live AI checks](docs/audit/grounding-deployed.txt) · [Scope and limits](docs/acceptance.md)

## Earlier production test · 100 WebSocket clients on 76da9ff

| Duration | Deliveries per client | Missing / duplicate / out of order | Peak live latency |
| --- | --- | --- | --- |
| 30 min 1.9 s | 774 | **0 / 0 / 0** | **418 ms** |

All 100 clients followed the same match through 13 fixtures and 25 innings changes. The peak including clock uncertainty was **524.5 ms**, below the one-second limit. The test counted replay toward completeness and timed live frames separately.

[Successful CI run](https://github.com/codewith-raj/krikbuzz-live/actions/runs/51176479097) · [Raw results](docs/audit/soak-renewal-100.json) · [Earlier failures and limits](docs/production.md) · [API health](https://krikbuzz-live-eight.vercel.app/api/health)

<details open>
<summary><strong>Try the demo in two browser tabs</strong></summary>

1. Open the [five-over match](https://krikbuzz-live-eight.vercel.app/?matchId=demo) twice. Compare the score as deliveries arrive.
2. Select the connection indicator → **Test reconnect** in one tab. Keep watching the other. Rejoin and replay the missed balls.
3. Ask **Who leads this innings?** Open **Show balls** and inspect a supporting delivery.
4. Sign in to predict the next over. Follow the countdown, then check your points in **Prediction history**.

[Mobile recap](docs/audit/recap.png) · [Desktop view](docs/audit/1440.png)

</details>

<details>
<summary><strong>How the live match works</strong></summary>

The demo targets a delivery every 2.25 seconds plus scheduling overhead. It runs independently of the tournament clock and connected viewers. Neon PostgreSQL stores every delivery. Raw WebSockets carry live events and replay. Gemini handles AI requests first, with Groq as backup and local Qwen for outages. Scores and statistics come from stored deliveries.

[Architecture](docs/architecture.md) · [Reproduce the test](docs/measurement.md) · [Deployment runbook](docs/deployment.md)

</details>

## Ask the Match

**[Follow a question from speech to evidence](docs/ai-grounding.md)** · [Run the 500 cases](docs/ai-evaluation.md) · [Interview walkthrough](docs/interview-walkthrough.md)

Ask **How many wickets fell in the last completed over?** or **पिछले ओवर में कितने विकेट गिरे**. Each lookup uses one room, fixture and sequence. A player outside the XI or a different competition gets an explanation. Both deterministic and Qwen-backed runs passed 500/500 final checks. The model alone matched 228/330 labels. The server validates all classifications and calculates every statistic.

[Ask a question](https://krikbuzz-live-eight.vercel.app/#ask) or open **More stats**. Try **Who hit the most sixes?**, **Who hit the most fours?**, **Who is on strike?** or **Who has the best economy?** Open **Show balls** to inspect the supporting deliveries. Leaders include ties and cover the match by default. Add “this innings” to narrow the comparison. Economy includes extras and requires at least one legal ball.

The commentary worker asks for one short line per ball. It checks each player name, number and outcome against that delivery. If the line fails validation or the model times out, the worker uses the existing template. The score goes out independently. [Provider routing and limits](docs/deployment.md#ai-providers)

## Live tournaments

Select **Tournaments** to switch between BPL and the 36-team Rising Star Cup, browse fixtures and review recent champions. Six BPL starts are reserved each day at four-hour intervals from midnight IST. RSC fills every break, pausing during BPL and resuming from the saved delivery. Both seasons restart automatically. [Scheduling rules, RSC roster, recovery and edge-case tests](docs/tournaments.md)

### Tournament news and fan rewards

[News](https://krikbuzz-live-eight.vercel.app/#news) follows the other league during each live broadcast. It covers completed games in the latest season with results, including the previous final until the new season records its first result. Open **Season records** for individual scores, boundaries, hat-tricks and tracked sixes. New sixes use a simulated flight distance. Older deliveries without a recorded distance are excluded from the distance record.

The [RSC gallery](docs/rsc-art.md) pairs all 36 team crests with the official roster names, mascots and colours. The tournament logo uses the supplied Rising Star Cup artwork.

[Predict an over](https://krikbuzz-live-eight.vercel.app/#pick) in BPL or RSC. Choose any question, confirm your pick and use **Next question** to try another. A check mark shows each saved answer. All six lock on the first delivery, even a wide or no-ball. If BPL interrupts the window, the countdown shows when RSC pauses and recalculates on resume.

| Question | Choices | What counts |
| --- | --- | --- |
| Runs | 0–5, 6–10, 11+ | All runs including extras |
| Boundaries | 0, 1, 2+ | Fours and sixes off the bat |
| Wickets | 0, 1, 2+ | Wickets lost |
| Sixes | 0, 1, 2+ | Sixes off the bat |
| Dot balls | 0–1, 2–3, 4+ | Scoreless deliveries including wickets |
| First ball | 0, 1–3, 4+ | First delivery including extras |

Earn up to **10 official points, 50 bonus XP and 6 Krik tokens per over**. Only Runs affects the public fan leaderboard. One reward notice combines the winnings. Fans who prefer reduced motion get a static notice.

Open your account to edit your name and one fan badge per league, filter prediction statistics by competition, and review the last 12 settled picks. Each exact pick earns one non-redeemable Krik token plus 10 official points for Runs or 10 XP for a bonus challenge. Only the Runs question awards three points for an adjacent range. Voided picks earn nothing. PostgreSQL calculates one reward per winning prediction, including past wins. Tokens carry across seasons and unlock Rookie, Opener, All-rounder, Match winner and Legend at 0, 1, 5, 15 and 50 tokens.

## BPL · Bharat Premier League

Select a crest to view a team's region and simulated playing XI. **Points table** shows all eight teams, **Matches** lists the next fixture and recent scores, and **Fan rankings** tracks prediction points separately. **Players** shows top run scorers and wicket takers, including current deliveries. The public `GET /api/bpl` response contains the standings, last four results, first storage cycle, number of completed matches and player totals from completed matches. The client adds the live match once, until it appears in the saved results.

Open **Full scorecard** for the batting and bowling tables, dismissal details, partnerships, fall of wickets, playing roles and runs per over. During a chase, select either team crest to switch innings. **C** marks the captain and **WK** the wicketkeeper. Choose **This over** on the live card to read compact ball-by-ball commentary. Select an earlier over from either innings, then use **Latest over** to resume following play.

Open **Match AI** on desktop or **Ask** on mobile to see both teams, the live score, run rate and recent scoring. Suggested questions change for the chase and result. **Voice Ask** uses browser speech recognition where supported. Review or edit the transcript before submitting. Every answer is pinned to a match and sequence. Select **Show balls** to inspect the supporting deliveries, or **Ask again** to refresh the answer. **History** keeps the last 30 questions and answers per room, in the current tab for guests and in PostgreSQL for signed-in fans. Clear them from History.

Open **Fan chat** to follow the score and latest deliveries while reading the conversation. Choose one of eight team badges or use the neutral BPL badge. Your account saves the choice for new posts. Each message keeps its original badge. Signed-in fans can select one emoji per match and per message. Pick another emoji to switch or select the same one again to remove it. Match reactions start fresh each fixture. Guests can read messages and see totals. Chat is plain text. Each account gets five valid attempts per match in ten seconds. High-confidence rules reject abuse before inference. Other messages require AI approval. Blocked or uncertain messages never enter visible history or the outbox.

Select **Predict an over** for live runs, team crests, run rate and legal deliveries. Confirm a range before the first ball. The history filters by match or season and shows each pick, result, status and points. Only settled picks count towards season points. All-time fan rankings remain separate.

All eight teams start on zero points. Each plays the other seven twice, reversing batting order for the second leg. The 56 league matches determine the top four. Playoffs count towards player totals only. Wins earn two points and ties earn one. Tiebreakers are aggregate net run rate, wins and registration order. NRR uses legal balls, charging the full quota for all-out innings. Form shows the last five completed results with the newest on the right. Select a team for the underlying totals and playing XI.

| Match | Stage | Pairing |
| --- | --- | --- |
| 57 | Semifinal | First vs second |
| 58 | Quarterfinal | Third vs fourth |
| 59 | Qualifier | Semifinal loser vs quarterfinal winner |
| 60 | Final | Semifinal winner vs qualifier winner |

A tied playoff goes to the higher league seed. The final result moves into Seasons and the next opening fixture waits for its scheduled slot. One deterministic seed formula drives every new BPL game. No team or batter receives a preferred stream. Existing historical results remain unchanged. Rankings, NRR, prediction points and the bracket use recorded play. Run `npm run test:season` against the isolated test database to replay all 60 matches and check every result.

The automated schedule owns the two T20 rooms. Admin simulation advances the independent five-over demo by one real persisted delivery. A scheduled room rejects forced deliveries and manual resets.

## Local quick start

Use Node 22.13+, npm and PostgreSQL 17. Copy `.env.example` to `.env`. Generate distinct random values for `POSTGRES_PASSWORD` and `JWT_SECRET` with the command in that file. Use a URL-safe database password and replace REPLACE in both database URLs. Keep secrets out of Git. For existing Postgres, supply URLs to two databases you own, one dedicated to tests with a name ending in `_test`. Skip Compose if both already exist.

```sh
npm ci
docker compose up -d --wait postgres
npm run migrate
npm run dev
```

Open port 3000. For a production run, stop dev, then use `npm run build` and `npm start`. The service worker is enabled in production. Use a fresh browser profile for dev after visiting production on the same origin. Signup creates a fan. Admin provisioning is optional and private via `npm run seed`. [Deployment, secrets, proxy, worker and rollback](docs/deployment.md)

## Google sign-in

Create a **Web application** client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Add the exact site origin `https://krikbuzz-live-eight.vercel.app` under Authorized JavaScript origins. Configure the consent screen and audience for the intended fans. For local development add `http://localhost:3000`. Set the public `GOOGLE_CLIENT_ID` on the server and redeploy. The browser fetches its configuration when the fan opens the account form. [Google setup guide](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)

Google Identity Services offers its account button and One Tap where supported. First use creates a fan and subsequent visits use Google's stable subject identifier. The server checks the signature, issuer, audience, expiry, verified email and browser nonce. Existing password users with the same email keep their original sign-in method. The email form also works independently. Run `node --import tsx tests/google.ts` against the dedicated test database to check registration, repeat sign-in and claim validation with signed fixtures.

## Architecture

[Clock, transactions and failure recovery](docs/architecture.md) · [Production runbook](docs/deployment.md)

```text
React + IndexedDB  <--- HTTP / raw WS --->  Express + ws room
                                                |      ^
                 due tick or admin -> row lock  |      | outbox + optional Redis
                                                v      |
                                     PostgreSQL transaction
                              balls, match state, picks, jobs, alerts
                                           |           |
                                  leased AI worker   Web Push
                                           |
                               annotations + summaries -> outbox
```

The public deployment runs the simulator, Web Push and llama.cpp in a Singapore daemon. The HTTP and WebSocket function reads the PostgreSQL outbox. The self-hosted Node configuration below supports Redis fan-out and an OpenAI-compatible provider. Without a model, scoring, replay, predictions and local lookup continue. New chat fails closed. The old CHAT_MODERATION flag has no effect. Push needs VAPID keys.

The simulation runs without viewers while the worker is active. All scheduler processes check a shared PostgreSQL clock under a row lock. Each successful tick allocates a sequence and commits everything before publishing. An instance serializes a live frame once for its room. The outbox retries on failure, and an independent per-room cursor scan repairs missing sequences. Socket replay buffers new writes before reading the cutoff. IndexedDB stores only the latest public scorecard and its contiguous cursor. [How replay, Ask and scaling work](docs/walkthrough.md)

## Public interface

JSON over one origin. Use `Content-Type: application/json` and `Authorization: Bearer TOKEN` for writes that require an account. The public read path and Ask need no session.

| Request | Body or result |
|---|---|
| GET /api/health | Exactly `{"status":"ok"}` |
| POST /api/auth/signup | `{"email":"fan@example.org","name":"Fan","password":"YOUR_PASSWORD"}` |
| POST /api/auth/login | Same without name. Both return `{token,user:{id,name,role}}`. Tokens expire in 12 hours. Passwords require at least 8 characters and at most 72 bytes. |
| GET /api/news/demo or /api/news/rsc | Latest result, season leaders, boundaries, hat-tricks and longest recorded six for BPL or RSC |
| GET /api/profile | Bearer required. Name, team badges, career and league totals, recent prediction results |
| PATCH /api/profile | Bearer required. Send name (1–40 characters), bplTeam and rscTeam (team code or null). Returns the updated profile. |
| GET /api/schedule | Server time, active room, next BPL slot and handoff time |
| GET /api/tournaments | Tables, results, bracket, players and recent completed seasons for both competitions |
| GET /api/matches | `{matches:[{id,seq,cycle,innings,over,runs,wickets,legalBalls,first,nextPrediction,balls,...}]}`. The demo is first. Use ?active=1 for only the live tournament. Use schedule.matchId or the returned snapshot id for room routes. The legacy schedule.active value demo means BPL. |
| GET /api/matches/demo/balls?since=100 | `{balls:[...]}` with every seq above 100 through the read cutoff. Default cursor 0. Optional through sets an inclusive upper sequence for historical evidence. |
| WS /ws?matchId=demo&since=100 | One JSON frame per delivery, `{type:"ball",seq,matchId,timestamp,cycle,innings,over,label,striker,nonStriker,bowler,batRuns,extra,extras,totalRuns,legal,wicket,dismissal,score,...}`. `replay-complete` carries cutoff. Other types are `commentary`, `chat`, `reaction` (target, revision and counts only), `leaderboard`, `summary`. |
| GET /api/matches/:id/prediction-window | Returns `{target,now,closesAt,pausing}` in the active scheduled room with times in Unix milliseconds. Returns null for the independent demo and outside an active tournament prediction window. |
| POST /api/matches/demo/predictions | Fan or admin. Use the current target, e.g. `{"innings":1,"over":3,"bucket":"6-10"}`. Returns `{prediction}`. GET with bearer returns `{predictions}` for your latest 20. Append `?season=current` to GET for all picks this season including settled over runs. |
| GET /api/matches/demo/leaderboard | `{leaderboard:[{rank,id,name,points}]}` |
| POST /api/matches/demo/chat | Fan or admin. `{"text":"What an over!"}` returns `{message}`. GET returns `{messages}` with up to 60 entries. New messages can include `team`, `cycle` and BPL match number `game`. |
| GET /api/matches/demo/chat/activity | Returns `{team,reactions}` for the current fixture and recent messages. Authentication includes your saved badge and your own selections in `mine`. |
| POST /api/matches/demo/chat/badge | Fan or admin. Send `{"team":"PTP"}` or use `null` for neutral. Returns `{team}`. |
| POST /api/matches/demo/chat/reactions | Fan or admin. Send `{"target":"match-1","emoji":"🔥"}` using the current storage cycle after `match-` or a message UUID. Use `null` for the emoji to clear it. Returns `{reaction}`. |
| POST /api/matches/demo/ask | `{"question":"Who leads this innings?"}` returns `{answer,matchId,asOfSeq,cycle,innings,metric,scope,language,ballIds,balls,source}` with player, team or over when applicable. Ball IDs are sequences in this match. Optional bearer saves the answer to private history. |
| GET /api/matches/demo/ask/history | Bearer required. Returns up to 30 saved answers with ball IDs, newest first. |
| DELETE /api/matches/demo/ask/history | Bearer required. Clears the caller’s saved answers for this room. |
| POST /api/matches/demo/simulate | Admin. Unscheduled rooms return `{ball}`. Scheduled rooms return HTTP 409. |
| GET /api/matches/demo/summaries | Latest eight innings reports with evidence IDs. Older reports remain persisted. |
| GET /api/matches/demo/push | Public VAPID key or null. Authenticated POST accepts a browser subscription and DELETE accepts `{endpoint}`. |

Bad inputs return 400, expired or absent auth 401, wrong role 403, missing match 404, conflict 409, oversized payload 413, rate limits 429 with Retry-After. Moderation returns 422 for rejected messages or 503 for uncertain decisions. Errors have a top-level `error`. See [shared types and scoring](shared/cricket.ts).

## Match conventions

- The first live BPL fixture pairs Patna Pirates with Punjabi Patakhas. New BPL fixtures are T20. Each side gets up to 120 legal deliveries or ten wickets, with the chase closing as soon as the target is reached. Five bowlers rotate in order for up to four overs each. Existing five-over fixtures keep their original limits through both innings and replay. Outcomes are seeded. Wides and no-balls add one extra, retain the legal slot and may repeat a display label. No-ball bat runs are zero in this simulator. Free hits suppress bowled dismissals. No other dismissal type is simulated. Overs use integer division and remainder. Rates use legal deliveries and return zero where undefined.
- The score after an innings end stays visible until the next delivery. Replay cursors are independent for `demo`, `bpl` and `rsc`. Each exhibition uses BPL squads and five overs per side. Exhibition statistics do not enter T20 standings. One-based over 4 contains 3.1–3.6. A completed over's strip stays visible until the next delivery. The server offers one target. An over locks on its first delivery, including extras. The last over offers the next innings or next league fixture opener. Across playoff boundaries picks pause until the next fixture begins. Picks close after the final. The UI includes optional cycle to guard stale submissions. Three-field clients always address the currently offered target. A three-field body alone cannot distinguish identical numbers a full cycle apart.
- Omit `question` to keep the runs contract. Optional question IDs are `runs`, `boundaries`, `wickets`, `sixes`, `dots` and `first`. Send a matching choice as a bucket string with ASCII hyphens. Append `&questions=all` to the season query to include every category. The default history returns runs only. Each fan can confirm once per question per over. Only settled runs picks by non-QA accounts enter the official fan leaderboard.
- Runs buckets are `0-5`, `6-10`, `11+`. A started partial over settles from its recorded deliveries. A never-started pick is void. Exact earns 10, adjacent runs ranges earn 3, other misses earn 0. Scores accumulate across cycles for each public match ID. Equal totals sort by ascending user UUID.
- Ask pins the match cycle and sequence before classification. The server computes the answer from the stored deliveries at that point. Wicket and boundary counts and the last completed over refer to the current innings. Summary highlights link back to their supporting deliveries. Commentary and summary jobs run independently of scoring.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run test:contract
npm run test:cloud
npm run test:scheduler
npm run test:season
npm run build
npx playwright install chromium
npm run test:e2e
docker compose --profile cache up -d redis
npm run test:dual
npm run rebuild
npm run test:realtime -- --base-url http://localhost:3000 --clients 50 --balls 30
```

Integration tests create and drop only their own random schema in the dedicated test database. Ports 3191–3198 must be free. On Windows the browser suite uses installed Chrome when available. Set `CHROME_CHANNEL` to override. Dual tests need `TEST_REDIS_URL`. To run both web replicas manually use `docker compose --profile dual up --build` on ports 3000 and 3001. Rebuild verifies the stored projection by replaying the current cycle in memory. The load test targets a running service. Use `npm run test:provider` only with authorized live model access. `npm run test:push` uses port 3196, temporary VAPID keys, isolated Chrome and a real browser push subscription. It checks that the background worker completes `showNotification` once for the live wicket. [Recorded run](docs/proof/push.txt). A visible OS banner was not confirmed.

[Verification evidence](docs/acceptance.md) covers local unit, contract, browser and two-process Redis tests, the live model, deployment handover and sustained WSS checks. The [runbook](docs/deployment.md) includes the public test commands and fallback procedures.
