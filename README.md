# Finance Lab observability

[Open the public observability portal](https://finance-lab-project.github.io/observability/). Visitors can explore an agent handoff, replay PR events, compare synthetic application timings and inspect the pilot DORA baseline. The contributor section links to the project and open instrumentation work.

## Contributing

Search [product issues](https://github.com/finance-lab-project/product/issues) before [opening a request](https://github.com/finance-lab-project/product/issues/new?template=work.yml&labels=component%3Aobservability). Describe one outcome and list all affected components. Use the [private reporting form](https://github.com/finance-lab-project/finance-lab/security/advisories/new) for sensitive reports.

Open a draft PR against `main` with `Refs finance-lab-project/product#N` and your verification results. Keep that issue open until the full outcome is accepted. See the [product review and merge rules](https://github.com/finance-lab-project/product#product-backlog).

## Publishing and access

GitHub Pages serves `main:/docs` at the organization project URL. In this repository, `docs/` is the public site root. Its JavaScript reads the public GitHub REST API anonymously, including when the visitor is signed into GitHub. The bundled PR #5 reference remains available when the API is unavailable. For a selected PR, the page inspects the latest 50 branch runs, up to eight matching runs, and up to 100 commits and reviews. The app benchmark and DORA cohort carry their own dates. Update these data alongside a public measurement or deployment receipt.

Public assets contain only public evidence. Keep raw OTLP exports, prompts, per-account token usage, billing, private host configuration and release evidence outside `docs/`. The operator link goes directly to GitHub, which authenticates visitors and enforces the private repository's membership. Recruiters and external contributors can inspect every public panel without an account. Changes go through the repository's normal review and CI.

The public trace download contains reconstructed job intervals in OTLP/HTTP JSON. Provider spans and token attribution require upstream instrumentation. Camunda and LangGraph are possible producers for that future integration. The [Grafana dashboard definition](docs/grafana.json) binds to the importing operator's selected Prometheus data source. The portal contains no hosted Grafana instance.

[Monitoring configuration and operating guide](ops/monitoring/README.md) covers the Caddy and host metrics, Prometheus queries and public status renderer. The backend acceptance fixture runs the staging probe against a real Spring process. Deployment receipts and the verified backup and restore stay in private release operations.

Run the exporter tests with `python3 -m unittest discover -s ops/agents -v`. CI also exercises the status page in Chromium with synthetic receipts.


## Measured workflow and study

Each verification run measures the exporter-test process at its source. Open the **Measured verification span** in the GitHub Actions job summary to find its OTLP/HTTP JSON, revision, run, attempt and PR when available. The span records success or failure and has no command arguments, raw environment or provider-billing data. GitHub retains job summaries with workflow runs under the repository's retention settings. Bundled public cohorts and study aggregates remain in version control.

An operator with a private OTLP/HTTP JSON export of OpenTelemetry GenAI client spans can pipe it to `python3 ops/agents/provider_usage.py`. Its output contains request counts and covered token aggregates. The utility deduplicates span identities and drops every free-text field. It reports incomplete totals as null, including when a provider omits token usage. Raw data stays within the operator environment. The public pilot has no live provider export or verified account-level costs.

The [matched context study](ops/agents/context-study.md) reports four actual first responses. The [delivery cohort](docs/delivery-cohort.json) maps 13 feature commits to a verified production outcome. Each commit is counted at its first observed release. The 21 November receipt supplies minute precision, so the deployment interval is rounded. We classify v0.4.0 as planned from its scheduled production record. Counts for failures, repairs and incomplete classifications stay visible without inferring zero from absent data. [DORA definitions](https://dora.dev/guides/dora-metrics/)

## Recorded provider handoff

The [hosted pilot](https://github.com/finance-lab-project/finance-lab/issues/249) links the assigned issue, provider start/finish events from GitHub, a technical review, a workflow approval wait, both attempts and the merge on the reviewed revision. [Public event ledger](docs/copilot-handoff.json). The portal exports the lifecycle in OTLP/HTTP JSON and links every interval to its source. It reads up to 100 timeline items for other selected public PRs and marks incomplete API coverage. A native provider session includes tools and waiting and supplies no inference token count. Individual model calls require a provider-side export. Historical event times and order survive replay; generated export IDs are unique per download.
