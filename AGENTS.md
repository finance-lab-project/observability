# Finance Lab observability contributors

Read the [shared Finance Lab instructions](.github/copilot-instructions.md) together with this file. The shared profiles and skills in this checkout are pinned in [the governance revision](.github/finance-lab-agents.rev).

This repository owns sanitized workflow and delivery measurements. The initial import preserves the exporter and synthetic test from [the active source](https://github.com/finance-lab-project/finance-lab/tree/e06fc91da968bedb02d11a0ac1b9193c89998a7e/ops). Run `python3 -m unittest discover -s ops/agents -p 'test_*.py' -v`. The test mocks the service query and uses a temporary directory. The repository also owns the public portal, monitoring configuration and status renderer. Private deployment and backup operations belong to the release operator.

Use the [product backlog](https://github.com/finance-lab-project/product#product-backlog) for public work. Anton selects the issue. Open one draft PR in each affected repository against `main` with `Refs finance-lab-project/product#N`. Keep one handoff in that issue, including review, checks and merged revisions. Keep it open until all components and required product pins are accepted. Anton marks drafts ready and merges after passing CI and independent Codex or Copilot review on the current head. The protected job is `Build and tests / verify`.
