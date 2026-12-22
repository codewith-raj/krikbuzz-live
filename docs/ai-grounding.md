# How Ask proves an answer

[Live match](https://krikbuzz-live-eight.vercel.app/?matchId=demo#ask) · [Evaluation](ai-evaluation.md) · [Read the production checks](audit/grounding-production.txt)

A fan asks **How many wickets fell in the last completed over?** The answer must survive another delivery arriving while the language model is busy.

1. **Freeze the match.** [Ask](../server/ai.ts) reads the room’s state and sequence together. That snapshot identifies the cycle, innings, playing XIs and format. [History](../server/db.ts) reads only deliveries for that room and cycle up to the captured sequence. An innings or fixture change during inference leaves the original answer intact.
2. **Resolve the question.** [The planner](../server/query.ts) normalizes Unicode, case, punctuation and Devanagari digits. It detects English, Hindi or Hinglish and resolves full roster names before translating cricket terms. Club names and codes must match a playing side. The requested competition must agree with the fixture. Conflicting sides, partial names, unconsumed words, future periods and conflicting metrics can end the request here. A refusal has an explanation and no ball evidence.
3. **Choose a statistic and scope.** A strict Zod plan identifies metric, language, scope and optional player, team, innings and over. A player’s team determines their batting innings or the opposite bowling innings. Explicit conflicting innings are rejected. A provider may classify the question independently. The server checks its label against the resolved plan. A disagreement gives “Checked lookup” and an outage gives “Local lookup”. Neither can replace an entity, change the period or compute the answer.
4. **Calculate from deliveries.** Completed overs equal the number of legal balls divided by six, rounded down. In the selected innings, collect every delivery with that one-based over number, including wides and no-balls. Count wicket flags. With fewer than six legal balls, explain that no over is complete. A target becomes knowable immediately at the end of the first innings. Economy uses runs conceded including extras per six legal deliveries. Ties are compared before rounding.
5. **Return evidence.** The renderer rejects nonfinite text, mismatched room or cycle, future sequences and unordered evidence. The response includes the snapshot identity, metric, source, IDs and supporting balls. A filtered positive count can cite only matching events. Zero counts use the examined range when available. A fan can inspect the deliveries and ask again for a new snapshot.

## Scope to demonstrate

| Try | Expected behavior |
| --- | --- |
| Who is the top scorer in the World Cup? | Explain that the competition is outside the selected fixture. |
| How many runs did Virat Kohli score in this match? | Explain the roster lookup failure. No substitute player. |
| पिछले ओवर में कितने विकेट गिरे | Count wickets in the last completed over. |
| Pichle over mein kitne wickets gire | Use the same calculation. |
| First innings score, then in a separate question compare both innings | Retain the first innings across the chase. Wait for both innings to start before comparing. |
| How many runs? | Ask whose runs the fan means. |

Supported history is within the selected cycle. Match-wide leader and economy questions default to both innings. Ordinary counts default to this innings unless scoped. Use the full player spelling on the scorecard. Translation covers a finite cricket vocabulary and responses are in English. Unknown paraphrases can receive clarification. Older fixtures, career records, external scores, shot direction, ball speed and future outcomes are outside the evidence.

## Providers and failure handling

[Provider routing](../server/providers.ts) tries Gemini, Groq and a local adapter in order. The production local path queues a question for [Qwen](../server/inference.ts). A standalone Node server can use a compatible endpoint instead. Hosted JSON choices are checked against strict schemas. Local decoding uses a constrained label grammar. Only the question goes to the Ask classifier.

- Ask coalesces identical in-flight lookups within a process and caches successful labels for 15 seconds. Keys include text, match, cycle, sequence, language, metric, entity and period. The cache holds at most 256 entries. Answers are recomputed.
- Each provider has separate lane limits for Ask, moderation, commentary and summaries. Hosted daily allowances are reserved in PostgreSQL. Quota and authorization failures cool down the provider. Other failures cool down the affected lane. Network deadlines bound each attempt. The compatible adapter permits one retry. Counters track successes, failures, outstanding requests, last duration and cooldown in each process.
- Chat consumes its account and room quota before classification. Unicode normalization and strong abuse patterns catch direct attacks. Contextual approval is required for remaining messages. A block returns 422, a sixth attempt within ten seconds returns 429, and unchecked messages return 503. Only approval permits a transactional message and outbox write. A finite lexicon and classifier cannot guarantee perfect moderation.

## One canonical line

The scoring transaction inserts a unique commentary job. [Workers](../server/jobs.ts) claim work with a 45-second lease and a new attempt number. Generation runs outside the match lock. A [line](../server/ball-line.ts) must match the delivery’s subject, outcome grammar and optional opponent. Unknown names, invented numbers or extra descriptions fail validation. The worker switches to a deterministic template on invalid output, timeout or outage. The model has a 4.8-second line budget.

A completion transaction checks the lease attempt and updates only a null commentary field. That transaction records metrics, publishes the event and removes the job. A crash before commit releases work after lease expiry. Database failures reschedule with bounded backoff. This guarantees a single canonical stored line even if a provider call repeats. Eventual coverage requires a working database and worker. [The recovery test](../tests/commentary.ts) finishes a stale worker after a replacement and checks exactly one event for each delivery.
