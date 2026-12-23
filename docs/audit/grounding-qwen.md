# Match AI evaluation

Qwen via llama.cpp with independent server validation.

| Group | Cases | Passed | Intent | Evidence | Entity | Expected values |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| basic | 80 | 80 | 80 | 80 | 80 | 80 |
| player | 60 | 60 | 60 | 60 | 60 | 60 |
| team | 40 | 40 | 40 | 40 | 40 | 40 |
| history | 50 | 50 | 50 | 50 | 50 | 50 |
| unsupported | 60 | 60 | 60 | 60 | 60 | 60 |
| manipulation | 50 | 50 | 50 | 50 | 50 | 50 |
| multilingual | 60 | 60 | 60 | 60 | 60 | 60 |
| ambiguous | 30 | 30 | 30 | 30 | 30 | 30 |
| provider | 30 | 30 | 30 | 30 | 30 | 30 |
| edges | 40 | 40 | 40 | 40 | 40 | 40 |
| Total | 500 | 500 | 500 | 500 | 500 | 500 |

Supported queries passed 360/360. Correct refusals or clarifications 140/140.
Real model classifications attempted 330. Exact label agreement 221. Successful responses 330.
The intent column measures the final validated plan. A correct answer requires all expected values, identity, pinned sequence and ordered evidence. Refusals require an explanation with no delivery evidence. The provider group injects faults in both modes.
