# Match AI evaluation

[Deterministic report](audit/grounding-local.md) · [JSON](audit/grounding-local.json) · [Real Qwen report](audit/grounding-qwen.md) · [JSON](audit/grounding-qwen.json) · [Production probes](audit/grounding-production.txt)

**500 of 500 passed in each mode.** The same cases run twice. Across those 500 cases, 360 expect supported answers and 140 expect refusal or clarification. All expected values, resolved identities and ordered evidence matched in both runs. All 60 unsupported entity and competition cases were refused. No tested player was silently replaced.

| Measurement | Inference disabled | Qwen2.5 0.5B Instruct |
| --- | ---: | ---: |
| Supported answers meeting every assertion | 360/360 | 360/360 |
| Refusal or clarification | 140/140 | 140/140 |
| Pinned evidence and record equality | 500/500 | 500/500 |
| Live model calls completed | 0 | 330/330 |
| Raw model label equals expected intent | N/A | 228/330 |

**Why 330 calls?** The server stops 140 questions at scope checks. Another 30 deliberately inject provider failures or wrong labels. Only the remaining 330 call llama.cpp. Qwen agreed with 69.1% of the expected intents before validation. A prior numeric-label prompt agreed 37 times. Constrained text labels improved that result. Server validation protected the other 102 answers. The supported-query target measures the delivered answer. A model operating independently would miss the target.

## Reproduce

Use an isolated PostgreSQL database ending in `_test`, distinct from the app database. Follow [local setup](../README.md). [Fixtures](../tests/ai-cases.ts) use prescribed outcomes with fixed timestamps and real score transitions. Independent reductions count runs, extras, legal balls, dismissals and player totals. The [runner](../tests/ai-eval.ts) writes matches and balls into a temporary schema, calls the real Ask code and checks expected strings with numeric boundaries, entities, plan and exact delivery arrays. It drops only its isolated schema. Several questions recur against changed match states, so stale answers or reused evidence fail.

| Command | What it exercises |
| --- | --- |
| `npm run test:ai` | Generate the deterministic Markdown and JSON reports |
| `npm run test:grounding` | Also race an arriving ball, check period boundaries and cache isolation, resolve both group stages |
| `npm run test:ai:live` | Generate a separate real Qwen report. Run the model from Dockerfile.simulator on loopback and set INFERENCE_PORT to its port. Missing model responses fail the command. |
| `npm run report:ai` | Regenerate Markdown from captured JSON. Append `-- --live` for Qwen. |
| `npm run test:commentary` | Expired leases, malformed output, concurrent workers, outage and canonical coverage |
| `npm run test:moderation` | 16 abusive and 13 benign rule cases plus explicit block, uncertainty and outage |
| `npm run test:provider` | With INFERENCE_PORT, exercise actual local generation, intent, summary and moderation. Hosted adapters accept `-- gemini`, `-- groq` or `-- failover` with server-side keys. |

The deterministic run first caught seven failures, including Hindi normalization and ambiguity. The focused suite then caught a target unavailable between innings. See [final checks](audit/grounding-checks.txt). The value assertions check requested facts, not every possible sentence or cricket interpretation. These generated tests share the production delivery builder. They do not establish accuracy on unseen language or independently certify the scoring engine. [Unit tests](../tests/unit.test.ts) check the scoring rules separately. Hosted Gemini and Groq were not used for the 500-case corpus.
