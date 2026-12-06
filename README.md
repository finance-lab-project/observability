# Finance Lab observability

[Open the public observability portal](https://finance-lab-project.github.io/observability/). Visitors can explore an agent handoff, replay PR events, compare synthetic application timings and inspect the pilot DORA baseline. The contributor section links to the project and open instrumentation work.

## Publishing and access

GitHub Pages serves `main:/docs` at the organization project URL. In this repository, `docs/` is the public site root. Its JavaScript reads the public GitHub REST API anonymously, including when the visitor is signed into GitHub. The bundled PR #5 reference remains available when the API is unavailable. For a selected PR, the page inspects the latest 50 branch runs, up to eight matching runs, and up to 100 commits and reviews. The app benchmark and DORA cohort carry their own dates. Update these data alongside a public measurement or deployment receipt.

Public assets contain only public evidence. Keep raw OTLP exports, prompts, per-account token usage, billing, private host configuration and release evidence outside `docs/`. The operator link goes directly to GitHub, which authenticates visitors and enforces the private repository's membership. Recruiters and external contributors can inspect every public panel without an account. Changes go through the repository's normal review and CI.

The public trace download contains reconstructed job intervals in OTLP/HTTP JSON. Provider spans and token attribution require upstream instrumentation. Camunda and LangGraph are possible producers for that future integration. The [Grafana dashboard definition](docs/grafana.json) binds to the importing operator's selected Prometheus data source. The portal contains no hosted Grafana instance.

[Monitoring configuration and operating guide](ops/monitoring/README.md) covers the Caddy and host metrics, Prometheus queries and public status renderer. The backend acceptance fixture runs the staging probe against a real Spring process. Deployment receipts and the verified backup and restore stay in private release operations.

Run the exporter tests with `python3 -m unittest discover -s ops/agents -v`. CI also exercises the status page in Chromium with synthetic receipts.

