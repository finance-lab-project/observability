# Bounded context study, December 6, 2026

Two independent OpenAI Codex workers each handled a routing task and a release decision in their existing development sessions. One worker received scoped routing and expanded release evidence. The other received scoped release and expanded routing evidence. The expanded condition adds stale evidence. Both workers were asked to give their first answer as JSON arrays using only the supplied evidence. They received no answers or corrections. The answer key was fixed before dispatch.

| Condition | Tasks | Exact JSON values | UTF-8 bytes of task text |
| --- | ---: | ---: | ---: |
| Scoped | 2 | 1 | 664 |
| Expanded | 2 | 2 | 1,030 |

Both workers chose the right repository, issue number, release decision and missing receipt. One returned numeric `412` where the fixed key expects `EX-412`. The question requested an issue number and left the representation ambiguous. The strict score measures a formatting mismatch. It gives no basis for attributing better reasoning to a longer context. Task text shrank by 35.5% in this sample. Byte counts exclude the shared instructions, previous session context and message wrappers.

These four responses are a paired context pilot with two routine task types. Each context occurred twice, first within each worker's batch for scoped and second for expanded. Task order and pre-existing session history were not controlled. There was one attempt per task and condition. The runtime confirms direct Codex workers, but supplied no exact serving model, reasoning setting, token counter, active inference time or billing attribution. There was no separately invoked paid API. Actual incremental and allocated cost per accepted result are unknown. This pilot contains zero cross-model pairs, code changes, UI judgments or comparative subscription-billing observations.

**Routing decision.** Keep the existing model route for implementation, UI, release and ambiguous decisions. Route deterministic schema checks to the validator. Preserve qualified identifiers in machine handoffs, even with short task inputs. Use a human or the stronger authorized route when required release evidence is ambiguous. Revert context reduction if a protected acceptance check regresses. Any future model comparison needs a second verified model on the approved allowance, fresh sessions, counterbalanced order and the same task and acceptance criteria.

[Scored synthetic inputs and returned answers](../../docs/context-study.json) · [Scoring implementation](../../docs/measurements.mjs) · [Live study](https://finance-lab-project.github.io/observability/#study)

Replay with `node --test src/test/measurements.test.mjs`. The answers in the fixture are the observed first responses. Running the verifier repeats scoring only.
