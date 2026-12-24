# AI usage log

## Development assistance

Codex helped inspect and edit the project, draft documentation, write tests, and diagnose deployment and realtime failures. Verification counts below come from command output, stored deliveries, or scoped provider logs. [Test command output](audit/dec23/commands.txt) · [Acceptance report](acceptance.md)

## Runtime AI

| Internal lane | Use | Validation and fallback |
| --- | --- | --- |
| `ask` | Classifies a question into a supported cricket lookup | The server calculates the answer from stored deliveries at a fixed sequence. Unsupported requests get an explanation and examples. |
| `commentary` | Drafts a short line per delivery | Validation checks the recorded players and outcome. A failed generation uses a template. Score delivery continues independently. |
| `moderation` | Classifies fan messages | A blocked message returns HTTP 422 and stays out of public chat. Uncertain or unavailable classification fails closed. |
| `summary` | Produces an innings summary and highlights | The worker validates recorded facts and attaches delivery evidence. |

The configured hosted order is Gemini, then Groq. The worker can also use local Qwen. These are internal lane names from the implementation. The supplied assignment defines public REST and WebSocket contracts and gives no separate list of required AI tool names. [Providers](../server/providers.ts) · [Grounding and safeguards](ai-grounding.md) · [Public contract](api-contract.md)

## Recorded evidence

| Date | Observation | Scope |
| --- | --- | --- |
| December 23, 2026 | 500/500 cases passed with inference disabled and 500/500 passed in the Qwen-backed benchmark. Qwen matched 221 of 330 raw intent labels before the server validated the plan. | Isolated PostgreSQL fixture suite. [Evaluation](ai-evaluation.md) |
| December 23, 2026 | 146 of 149 stored demo lines were marked AI-generated and 3 were marked template. | Scoped production sample with a temporary audit worker. [Commentary and 20 examples](audit/dec23/commentary.md) |
| December 23, 2026 | The captured Vercel log window contains 14 Gemini Ask decisions, 2 Groq Ask decisions, 1 Gemini moderation decision, and 2 Gemini Ask fallback events. | Selected log events from the audit window. [AI audit output](audit/dec23/ai.txt) |

The audit samples cover specific runs. Runtime limits use the `daily_usage` counters, and the `commentary_metrics` table records provider results, validation failures, and retries for instrumented delivery jobs. The deployed simulator and local inference worker depend on available hosting capacity. [Provider settings and recovery](deployment.md#ai-providers)
