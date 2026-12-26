# 90-second reviewer walkthrough

Use a disposable local database and a separate Chrome profile. Build with `npm run build`, start the production-style gateway paired with the [resident worker and private model](deployment.md) on the same isolated database and check [freshness](http://localhost:3000/api/freshness). Use the production build locally for service-worker caching. Confirm the demo advances and the public scorecard has loaded online before taking the browser offline. Turn off personal notifications and hide account, address bar and developer tools.

Open [the demo](http://localhost:3000/?matchId=demo) in two tabs, tile the windows and sign into the left one with a disposable fan account. Leave the right one as a guest. Begin early in an over. Keep browser audio muted and add captions. Neither an admin simulation request nor a public chat message is needed.

| Time | Action | Caption or narration |
| --- | --- | --- |
| 00–10 | Keep both scores visible. | Both tabs receive the same deliveries in order. |
| 10–30 | Select the connection indicator and **Test reconnect** on the left. Let it reconnect automatically after ten seconds. Open **Replay** and return to live. | The right tab keeps scoring. The left recovers missing deliveries from its saved sequence. |
| 30–45 | Expand the signed-in tab, choose a runs range and confirm. Scroll to its history entry as the target starts. | The server locks this pick on the first delivery, even if it is an extra. |
| 45–60 | Ask “How many runs in the last completed over?” Select **Show balls**. Add every delivery, including extras. | Check the answer against the saved deliveries. |
| 60–70 | Return to live. Show a new commentary item changing from Instant to AI and verify its player and outcome. If it stays Template, record the fallback. | Only the AI label counts as a validated generation. |
| 70–80 | Put the browser context offline, reload the same page and open **Full scorecard**. Restore connectivity. | The cached public scorecard works offline. |
| 80–90 | Open **Connection details & timing**. Show the sequence, recovered deliveries, round trip, uncertainty and annotation sources. | These values describe this browser session. The release report has the multi-client results. |

The local capture used two Chrome views at 640 × 720, then one at 1280 × 720. Frames sampled twice per second were encoded to H.264 with a separate caption strip. The recorded example shows an over-four pick of 6–10 locking and an 18-run third over with a wide. Re-record using the actual values if the fixture changes. The local MP4 stays outside Git. No external upload is required.
